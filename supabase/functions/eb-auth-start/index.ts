import {
  callEnableBanking,
  createServiceClient,
  getCorsHeaders,
  HttpError,
  jsonResponse,
  verifyOwnerUser,
} from '../_shared/enableBanking.ts';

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
    const aspspName = String(body.aspsp_name || 'Novo Banco').trim();
    const aspspCountry = String(body.aspsp_country || 'PT').trim().toUpperCase();
    const redirectUri = (
      Deno.env.get('ENABLE_BANKING_REDIRECT_URI') ||
      'https://nunoserrapedro.github.io/portfolio-dashboard/?bank_callback=1'
    ).trim();

    if (!aspspName || aspspCountry.length !== 2) {
      throw new HttpError(400, 'Invalid bank name or 2-letter country code.');
    }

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
