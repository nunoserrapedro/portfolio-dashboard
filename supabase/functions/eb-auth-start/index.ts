import {
  callEnableBanking,
  createServiceClient,
  getCorsHeaders,
  HttpError,
  jsonResponse,
  verifyOwnerUser,
} from '../_shared/enableBanking.ts';

interface AspspEntry {
  name?: string;
  country?: string;
  bic?: string;
}

function normalizeBankName(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

async function resolveOfficialAspsp(
  requestedName: string,
  requestedCountry: string
): Promise<{ name: string; country: string }> {
  const resp = await callEnableBanking<{ aspsps?: AspspEntry[] }>(
    `/aspsps?country=${encodeURIComponent(requestedCountry)}`,
    { method: 'GET' }
  );
  const list = resp.aspsps || [];
  if (list.length === 0) {
    return { name: requestedName, country: requestedCountry };
  }

  const targetNorm = normalizeBankName(requestedName);

  // 1. Exact case-insensitive match
  const exact = list.find(
    (a) => a.name && a.name.toLowerCase() === requestedName.toLowerCase()
  );
  if (exact?.name) {
    return { name: exact.name, country: exact.country || requestedCountry };
  }

  // 2. Normalized exact match (handles "Novobanco" <-> "Novo Banco", accents, punctuation)
  const normExact = list.find(
    (a) => a.name && normalizeBankName(a.name) === targetNorm
  );
  if (normExact?.name) {
    return { name: normExact.name, country: normExact.country || requestedCountry };
  }

  // 3. Substring match preferring non-business/personal variants
  const partialMatches = list.filter(
    (a) =>
      a.name &&
      (normalizeBankName(a.name).includes(targetNorm) ||
        targetNorm.includes(normalizeBankName(a.name)))
  );
  if (partialMatches.length > 0) {
    const personal =
      partialMatches.find(
        (a) =>
          a.name &&
          !/business|corporate|empresas|pro\b/i.test(a.name)
      ) || partialMatches[0];
    if (personal?.name) {
      return { name: personal.name, country: personal.country || requestedCountry };
    }
  }

  const sample = list
    .map((a) => a.name)
    .filter(Boolean)
    .slice(0, 20)
    .join(', ');
  throw new HttpError(
    422,
    `Bank "${requestedName}" not found in ${requestedCountry}. Available in ${requestedCountry}: ${sample}`
  );
}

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

    const body = await req.json().catch(() => ({}));
    const requestedName = String(body.aspsp_name || 'Novobanco').trim();
    const requestedCountry = String(body.aspsp_country || 'PT').trim().toUpperCase();
    const redirectUri = (
      Deno.env.get('ENABLE_BANKING_REDIRECT_URI') ||
      'https://nunoserrapedro.github.io/portfolio-dashboard/'
    ).trim();

    if (!requestedName || requestedCountry.length !== 2) {
      throw new HttpError(400, 'Invalid bank name or 2-letter country code.');
    }

    const resolved = await resolveOfficialAspsp(requestedName, requestedCountry);
    const aspspName = resolved.name;
    const aspspCountry = resolved.country;

    const state = crypto.randomUUID();
    const validUntil = new Date(Date.now() + 90 * 86400 * 1000).toISOString();

    const authResp = await callEnableBanking<{ url?: string; authorization_id?: string }>(
      '/auth',
      {
        method: 'POST',
        body: JSON.stringify({
          access: { valid_until: validUntil },
          aspsp: { name: aspspName, country: aspspCountry },
          state,
          redirect_url: redirectUri,
          psu_type: 'personal',
        }),
      }
    );

    if (!authResp.url) {
      throw new HttpError(502, 'Enable Banking did not return an authorization URL.');
    }

    // Store pending state row for CSRF validation in eb-auth-callback
    const { error: insertErr } = await supabaseAdmin.from('bank_connections').insert({
      user_id: user.id,
      aspsp_name: aspspName,
      aspsp_country: aspspCountry,
      session_id: state,
      account_uids: [],
      consent_valid_until: validUntil,
      status: 'pending',
    });

    if (insertErr) {
      throw new HttpError(500, `Failed to record pending connection: ${insertErr.message}`);
    }

    return jsonResponse(req, {
      url: authResp.url,
      state,
      aspsp_name: aspspName,
      aspsp_country: aspspCountry,
    });
  } catch (err) {
    const status = err instanceof HttpError ? err.status : 500;
    const message = err instanceof Error ? err.message : 'Unexpected error';
    return jsonResponse(req, { error: message }, status);
  }
});
