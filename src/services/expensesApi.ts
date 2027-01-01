import { getSupabaseClient } from './supabaseClient';

export interface BankAccountInfo {
  uid: string;
  name?: string;
  iban?: string;
  currency?: string;
}

export interface BankConnection {
  id: string;
  user_id: string;
  aspsp_name: string;
  aspsp_country: string;
  session_id: string;
  account_uids: Array<string | BankAccountInfo>;
  consent_valid_until: string | null;
  status: 'pending' | 'active' | 'expired' | 'revoked' | 'error';
  created_at: string;
}

export interface ExpenseTransaction {
  id: string;
  user_id: string;
  account_uid: string;
  external_tx_id: string;
  booking_date: string;
  value_date: string | null;
  amount_eur: number;
  currency: string;
  merchant_name: string;
  description: string;
  category: string | null;
  is_excluded: boolean;
  exclusion_reason: string | null;
  created_at: string;
}

export interface FireBudgetRow {
  id: string;
  user_id: string;
  category: string;
  monthly_budget_eur: number;
  sort_order: number;
}

export interface ExpensesMonthBundle {
  budgets: FireBudgetRow[];
  connections: BankConnection[];
  transactions: ExpenseTransaction[];
  ytdTransactions: ExpenseTransaction[];
}

function getMonthBounds(monthYm: string): { start: string; end: string } {
  const [yStr, mStr] = monthYm.split('-');
  const year = Number(yStr);
  const month = Number(mStr); // 1-12
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    start: `${yStr}-${mStr}-01`,
    end: `${yStr}-${mStr}-${String(lastDay).padStart(2, '0')}`,
  };
}

export async function fetchExpensesMonthData(monthYm: string): Promise<ExpensesMonthBundle> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured.');

  const { start, end } = getMonthBounds(monthYm);
  const yearStart = `${monthYm.slice(0, 4)}-01-01`;

  // Load budgets first; if empty for this owner, seed default 2027 categories + transfer rules once
  let { data: budgets, error: budgetErr } = await supabase
    .from('fire_budgets')
    .select('*')
    .order('sort_order', { ascending: true });

  if (budgetErr) throw new Error(`Failed to load budgets: ${budgetErr.message}`);

  if (!budgets || budgets.length === 0) {
    const { error: seedErr } = await supabase.rpc('seed_owner_fire_defaults');
    if (seedErr) throw new Error(`Failed to initialize default FIRE budgets: ${seedErr.message}`);
    const reloaded = await supabase
      .from('fire_budgets')
      .select('*')
      .order('sort_order', { ascending: true });
    if (reloaded.error) throw new Error(reloaded.error.message);
    budgets = reloaded.data || [];
  }

  const connPromise = supabase
    .from('bank_connections')
    .select('*')
    .in('status', ['active', 'expired', 'error'])
    .order('created_at', { ascending: false });

  // Paginate YTD transactions (PostgREST default cap is 1000 rows/request)
  const fetchYtdTransactions = async (): Promise<ExpenseTransaction[]> => {
    const all: ExpenseTransaction[] = [];
    const pageSize = 1000;
    for (let page = 0; page < 10; page++) {
      const from = page * pageSize;
      const to = from + pageSize - 1;
      const { data, error } = await supabase
        .from('transactions')
        .select(
          'id, user_id, account_uid, external_tx_id, booking_date, value_date, amount_eur, currency, merchant_name, description, category, is_excluded, exclusion_reason, created_at'
        )
        .gte('booking_date', yearStart)
        .lte('booking_date', end)
        .order('booking_date', { ascending: false })
        .range(from, to);

      if (error) throw new Error(`Failed to load transactions: ${error.message}`);
      const batch = (data || []).map((t) => ({
        ...t,
        amount_eur: Number(t.amount_eur),
      })) as ExpenseTransaction[];
      all.push(...batch);
      if (batch.length < pageSize) break;
    }
    return all;
  };

  const [connRes, ytdTransactions] = await Promise.all([connPromise, fetchYtdTransactions()]);

  if (connRes.error) throw new Error(`Failed to load bank connections: ${connRes.error.message}`);

  const monthTransactions = ytdTransactions.filter(
    (t) => t.booking_date >= start && t.booking_date <= end
  );

  return {
    budgets: (budgets || []).map((b) => ({
      ...b,
      monthly_budget_eur: Number(b.monthly_budget_eur),
    })) as FireBudgetRow[],
    connections: (connRes.data || []) as BankConnection[],
    transactions: monthTransactions,
    ytdTransactions,
  };
}

async function extractFunctionError(error: unknown, fallback: string): Promise<string> {
  if (error && typeof error === 'object') {
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.text === 'function') {
      try {
        const raw = await ctx.text();
        if (raw) {
          try {
            const parsed = JSON.parse(raw);
            if (parsed?.error) return String(parsed.error);
            if (parsed?.message) return String(parsed.message);
          } catch {
            return raw;
          }
        }
      } catch {
        // ignore body read errors
      }
    }
    const msg = (error as { message?: string }).message;
    if (msg) return msg;
  }
  return fallback;
}

export async function startBankAuth(
  aspspName: string,
  aspspCountry: string
): Promise<{ url: string; state: string }> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured.');

  const { data, error } = await supabase.functions.invoke('eb-auth-start', {
    body: { aspsp_name: aspspName, aspsp_country: aspspCountry },
  });
  if (error) {
    throw new Error(await extractFunctionError(error, 'Failed to start bank authorization.'));
  }
  if (!data?.url) throw new Error(data?.error || 'Bank authorization URL missing.');
  return { url: data.url, state: data.state };
}

export async function completeBankAuth(
  code: string,
  state: string
): Promise<{ synced_count: number; connection: BankConnection }> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured.');

  const { data, error } = await supabase.functions.invoke('eb-auth-callback', {
    body: { code, state },
  });
  if (error) {
    throw new Error(await extractFunctionError(error, 'Failed to complete bank callback.'));
  }
  if (data?.error) throw new Error(data.error);
  return { synced_count: Number(data?.synced_count || 0), connection: data.connection };
}

export async function syncBankTransactions(days = 14): Promise<{
  synced_connections: number;
  inserted_transactions: number;
  expired_connections: string[];
  errors: Array<{ bank: string; error: string }>;
}> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured.');

  const { data, error } = await supabase.functions.invoke('eb-sync-transactions', {
    body: { days },
  });
  if (error) {
    throw new Error(await extractFunctionError(error, 'Failed to sync bank transactions.'));
  }
  if (data?.error) throw new Error(data.error);
  return {
    synced_connections: Number(data?.synced_connections || 0),
    inserted_transactions: Number(data?.inserted_transactions || 0),
    expired_connections: data?.expired_connections || [],
    errors: data?.errors || [],
  };
}

export async function updateTransactionCategory(params: {
  tx: ExpenseTransaction;
  targetCategory: string | null;
  markExcluded: boolean;
  exclusionReason?: string | null;
  applyRuleForMerchant: boolean;
}): Promise<{ updatedCount: number }> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured.');

  const { tx, targetCategory, markExcluded, exclusionReason, applyRuleForMerchant } = params;
  const resolvedCategory = markExcluded ? null : targetCategory || null;
  const resolvedReason = markExcluded ? exclusionReason || 'Excluded Transfer' : null;

  const { error: txErr } = await supabase
    .from('transactions')
    .update({
      category: resolvedCategory,
      is_excluded: markExcluded,
      exclusion_reason: resolvedReason,
    })
    .eq('id', tx.id);

  if (txErr) throw new Error(`Failed to update transaction: ${txErr.message}`);

  let updatedCount = 1;

  if (applyRuleForMerchant && tx.merchant_name.trim()) {
    const pattern = tx.merchant_name.trim();
    const { error: ruleErr } = await supabase.from('category_rules').upsert(
      {
        user_id: tx.user_id,
        match_pattern: pattern,
        target_category: markExcluded
          ? resolvedReason || 'Excluded Transfer'
          : resolvedCategory || 'Uncategorized',
        mark_excluded: markExcluded,
        priority: markExcluded ? 20 : 50,
        active: true,
      },
      { onConflict: 'user_id,match_pattern' }
    );
    if (ruleErr) throw new Error(`Saved transaction, but rule failed: ${ruleErr.message}`);

    // Retroactively recategorize all matching rows for this merchant
    const escaped = pattern.replace(/[%_]/g, '\\$&');
    const { data: bulkData, error: bulkErr } = await supabase
      .from('transactions')
      .update({
        category: resolvedCategory,
        is_excluded: markExcluded,
        exclusion_reason: resolvedReason,
      })
      .ilike('merchant_name', `%${escaped}%`)
      .select('id');

    if (!bulkErr && bulkData) {
      updatedCount = Math.max(1, bulkData.length);
    }
  }

  return { updatedCount };
}

export interface AiCategorySuggestion {
  tx_id: string;
  category: string | null;
  mark_excluded: boolean;
  exclusion_reason: string | null;
  confidence: 'high' | 'medium' | 'low';
  reason: string;
  suggested_pattern: string;
}

export async function requestAiCategorization(monthYm: string): Promise<{
  suggestions: AiCategorySuggestion[];
  analyzed_count: number;
}> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured.');

  const { data, error } = await supabase.functions.invoke('eb-ai-categorize', {
    body: { month_ym: monthYm },
  });
  if (error) {
    throw new Error(await extractFunctionError(error, 'AI categorization failed.'));
  }
  if (data?.error) throw new Error(data.error);
  return {
    suggestions: (data?.suggestions || []) as AiCategorySuggestion[],
    analyzed_count: Number(data?.analyzed_count || 0),
  };
}

export async function applyAiSuggestions(params: {
  userId: string;
  items: Array<{
    tx_id: string;
    category: string | null;
    mark_excluded: boolean;
    exclusion_reason: string | null;
    pattern: string;
  }>;
  saveRules: boolean;
}): Promise<{ appliedCount: number; rulesSaved: number }> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured.');

  let appliedCount = 0;
  let rulesSaved = 0;
  const seenPatterns = new Set<string>();

  for (const item of params.items) {
    const resolvedCategory = item.mark_excluded ? null : item.category || null;
    const resolvedReason = item.mark_excluded
      ? item.exclusion_reason || 'Excluded Transfer'
      : null;

    if (!item.mark_excluded && !resolvedCategory) continue;

    const { error: txErr } = await supabase
      .from('transactions')
      .update({
        category: resolvedCategory,
        is_excluded: item.mark_excluded,
        exclusion_reason: resolvedReason,
      })
      .eq('id', item.tx_id);

    if (txErr) {
      throw new Error(`Failed updating transaction: ${txErr.message}`);
    }
    appliedCount++;

    const cleanPattern = item.pattern.trim();
    if (params.saveRules && cleanPattern.length >= 3) {
      const key = cleanPattern.toLowerCase();
      if (!seenPatterns.has(key)) {
        seenPatterns.add(key);
        const { error: ruleErr } = await supabase.from('category_rules').upsert(
          {
            user_id: params.userId,
            match_pattern: cleanPattern,
            target_category: item.mark_excluded
              ? resolvedReason || 'Excluded Transfer'
              : resolvedCategory || 'Uncategorized',
            mark_excluded: item.mark_excluded,
            priority: item.mark_excluded ? 20 : 45,
            active: true,
          },
          { onConflict: 'user_id,match_pattern' }
        );
        if (!ruleErr) rulesSaved++;
      }
    }
  }

  return { appliedCount, rulesSaved };
}

