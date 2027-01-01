import {
  createServiceClient,
  getCorsHeaders,
  HttpError,
  jsonResponse,
  verifyOwnerUser,
} from '../_shared/enableBanking.ts';

interface TxCandidate {
  id: string;
  booking_date: string;
  merchant_name: string;
  description: string;
  amount_eur: number;
}

interface AiSuggestion {
  tx_id: string;
  category: string | null;
  mark_excluded: boolean;
  exclusion_reason: string | null;
  confidence: 'high' | 'medium' | 'low';
  reason: string;
  suggested_pattern: string;
}

const GEMINI_MODEL = 'gemini-3.5-flash-lite';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: getCorsHeaders(req) });
  }
  if (req.method !== 'POST') {
    return jsonResponse(req, { error: 'Method not allowed' }, 405);
  }

  try {
    const supabaseAdmin = createServiceClient();
    const user = await verifyOwnerUser(req, supabaseAdmin);

    const apiKey = (Deno.env.get('GEMINI_API_KEY') || '').trim();
    if (!apiKey) {
      throw new HttpError(
        503,
        'GEMINI_API_KEY secret is not configured in Supabase yet. Run: npx supabase secrets set GEMINI_API_KEY="YOUR_KEY"'
      );
    }

    const body = await req.json().catch(() => ({}));
    const monthYm = typeof body.month_ym === 'string' && /^\d{4}-\d{2}$/.test(body.month_ym)
      ? body.month_ym
      : null;

    // 1. Load user's exact FIRE budget categories
    const { data: budgetRows, error: budgetErr } = await supabaseAdmin
      .from('fire_budgets')
      .select('category')
      .eq('user_id', user.id)
      .order('sort_order', { ascending: true });

    if (budgetErr) {
      throw new HttpError(500, `Failed to load budget categories: ${budgetErr.message}`);
    }

    const expenseCategories = (budgetRows || []).map((r) => String(r.category));
    const incomeCategories = ['Income — Rental', 'Income — Other'];
    const validCategories = new Set([...expenseCategories, ...incomeCategories]);

    // 2. Load uncategorized non-excluded outflows (optionally scoped to month_ym)
    let txQuery = supabaseAdmin
      .from('transactions')
      .select('id, booking_date, merchant_name, description, amount_eur')
      .eq('user_id', user.id)
      .eq('is_excluded', false)
      .is('category', null)
      .lt('amount_eur', 0)
      .order('amount_eur', { ascending: true })
      .limit(45);

    if (monthYm) {
      const [y, m] = monthYm.split('-').map(Number);
      const startDate = `${monthYm}-01`;
      const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
      const endDate = `${monthYm}-${String(lastDay).padStart(2, '0')}`;
      txQuery = txQuery.gte('booking_date', startDate).lte('booking_date', endDate);
    }

    const { data: txRows, error: txErr } = await txQuery;
    if (txErr) {
      throw new HttpError(500, `Failed to load transactions: ${txErr.message}`);
    }

    const candidates = (txRows || []) as TxCandidate[];
    if (candidates.length === 0) {
      return jsonResponse(req, { suggestions: [], analyzed_count: 0 });
    }

    // 3. Call Gemini 2.5 Flash with strict JSON output
    const prompt = [
      'You are a personal finance categorization assistant for a household in Portugal (Lisbon/Cascais/Oeiras).',
      'Assign each bank transaction to the single best category from the allowed list below, OR mark it as excluded if it is clearly an internal transfer, brokerage transfer, or credit card bill settlement.',
      '',
      'ALLOWED EXPENSE CATEGORIES (use exact string):',
      ...expenseCategories.map((c) => `- ${c}`),
      '',
      'ALLOWED INCOME CATEGORIES (only for positive inflows, never outflows):',
      ...incomeCategories.map((c) => `- ${c}`),
      '',
      'GUIDELINES:',
      '- Portuguese bank prefixes like "COMPRA MB CARTAO 710 ", "COMPRA CARTAO 696 ", "COBRANCA SDD ", "TRF CRED SEPA+ " are noise — strip them when creating `suggested_pattern` so the rule matches future transactions cleanly (e.g. "POW CHICKS", "BURACA ROASTERS", "VICTORIA SEGUROS").',
      '- "PRESTACAO CH" means mortgage payment (Crédito Habitação).',
      '- Domain registrars, SaaS, streaming, cloud storage → Subscriptions.',
      '- Cafes, bakeries, pastelarias, coffee roasters → Coffee & Pastries.',
      '- Restaurants, fast food, Uber Eats, Glovo, Bolt Food → Dining & Food Delivery.',
      '- Supermarkets, fruit shops, butcher, fishmonger → Groceries.',
      '- Fuel stations (Galp, Petrogal, Repsol, BP, Prio, Cepsa, Moeve) and EV chargers → "Fuel (Audi Q5 + EV charging)".',
      '- Tolls (Via Verde, Brisa), parking (EMEL, Telpark), car service → "Car Running Costs (Audi maint/tires/IUC/tolls)".',
      '- IMPORTANT: `category` MUST be copied verbatim from ALLOWED EXPENSE CATEGORIES above (including any parentheses).',
      '- If truly ambiguous (e.g. a generic person-to-person MBWay transfer with no hint), set confidence to "low" and pick the most plausible category or null.',
      '',
      'Return a JSON object with shape:',
      '{ "suggestions": [ { "tx_id": string, "category": string | null, "mark_excluded": boolean, "exclusion_reason": string | null, "confidence": "high" | "medium" | "low", "reason": string (max 8 words), "suggested_pattern": string (clean merchant substring, 3-30 chars) } ] }',
      '',
      'TRANSACTIONS TO CATEGORIZE:',
      JSON.stringify(
        candidates.map((c) => ({
          tx_id: c.id,
          date: c.booking_date,
          merchant: c.merchant_name,
          description: c.description,
          amount_eur: c.amount_eur,
        }))
      ),
    ].join('\n');

    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;
    const payload = JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json',
      },
    });

    let geminiRes: Response | null = null;
    let lastErrText = '';
    for (let attempt = 0; attempt < 3; attempt++) {
      const res = await fetch(geminiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: payload,
      });
      if (res.ok) {
        geminiRes = res;
        break;
      }
      lastErrText = await res.text();
      if ((res.status === 503 || res.status === 429) && attempt < 2) {
        await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
        continue;
      }
      throw new HttpError(
        502,
        `Gemini API error (${res.status}): ${lastErrText.slice(0, 300)}`
      );
    }

    if (!geminiRes) {
      throw new HttpError(502, `Gemini API error: ${lastErrText.slice(0, 300)}`);
    }

    const geminiData = await geminiRes.json();
    const rawText = geminiData?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    if (!rawText) {
      throw new HttpError(502, 'Gemini returned an empty response.');
    }

    let parsed: { suggestions?: unknown[] };
    try {
      parsed = JSON.parse(rawText);
    } catch {
      throw new HttpError(502, 'Gemini returned invalid JSON.');
    }

    const allValidList = [...expenseCategories, ...incomeCategories];
    const resolveCategory = (raw: string | null): string | null => {
      if (!raw) return null;
      const trimmed = raw.trim();
      if (!trimmed) return null;
      if (validCategories.has(trimmed)) return trimmed;
      const lower = trimmed.toLowerCase();
      // Case-insensitive exact match
      const exact = allValidList.find((c) => c.toLowerCase() === lower);
      if (exact) return exact;
      // Prefix match (e.g. "Fuel" -> "Fuel (Audi Q5 + EV charging)")
      const prefix = allValidList.find((c) => c.toLowerCase().startsWith(lower));
      if (prefix) return prefix;
      // Base name before parentheses match
      const base = allValidList.find((c) => {
        const baseName = c.split('(')[0].trim().toLowerCase();
        return baseName === lower || lower.startsWith(baseName);
      });
      return base || null;
    };

    const candidateById = new Map(candidates.map((c) => [c.id, c]));
    const cleanSuggestions: AiSuggestion[] = [];

    for (const item of parsed.suggestions || []) {
      const row = item as Record<string, unknown>;
      const txId = String(row.tx_id || '');
      const orig = candidateById.get(txId);
      if (!orig) continue;

      const markExcluded = Boolean(row.mark_excluded);
      const rawCat = typeof row.category === 'string' ? row.category.trim() : null;
      const validCat = !markExcluded ? resolveCategory(rawCat) : null;

      const confRaw = String(row.confidence || 'low').toLowerCase();
      const confidence: 'high' | 'medium' | 'low' =
        confRaw === 'high' || confRaw === 'medium' ? confRaw : 'low';

      const pattern = String(row.suggested_pattern || orig.merchant_name || '')
        .trim()
        .slice(0, 40);

      cleanSuggestions.push({
        tx_id: txId,
        category: validCat,
        mark_excluded: markExcluded,
        exclusion_reason: markExcluded
          ? String(row.exclusion_reason || 'Internal Transfer').slice(0, 40)
          : null,
        confidence,
        reason: String(row.reason || '').trim().slice(0, 80),
        suggested_pattern: pattern,
      });
    }

    return jsonResponse(req, {
      suggestions: cleanSuggestions,
      analyzed_count: candidates.length,
    });
  } catch (err) {
    const status = err instanceof HttpError ? err.status : 500;
    const message = err instanceof Error ? err.message : 'Unexpected error';
    return jsonResponse(req, { error: message }, status);
  }
});
