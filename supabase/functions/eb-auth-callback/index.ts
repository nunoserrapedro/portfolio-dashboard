import {
  BankConnectionRow,
  callEnableBanking,
  CategoryRuleRow,
  createServiceClient,
  getCorsHeaders,
  HttpError,
  jsonResponse,
  syncConnectionTransactions,
  verifyOwnerUser,
} from '../_shared/enableBanking.ts';

interface EnableBankingSessionResponse {
  session_id?: string;
  aspsp?: { name?: string; country?: string };
  access?: { valid_until?: string };
  accounts?: Array<{
    uid?: string;
    account_id?: { iban?: string };
    name?: string;
    currency?: string;
  }>;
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
    const code = String(body.code || '').trim();
    const state = String(body.state || '').trim();

    if (!code || !state) {
      throw new HttpError(400, 'Missing authorization code or state.');
    }

    // Verify CSRF state matches a pending connection owned by this user
    const { data: pending, error: pendingErr } = await supabaseAdmin
      .from('bank_connections')
      .select('*')
      .eq('user_id', user.id)
      .eq('session_id', state)
      .eq('status', 'pending')
      .maybeSingle();

    if (pendingErr || !pending) {
      throw new HttpError(400, 'Invalid or already-consumed bank authorization state.');
    }

    const sessionResp = await callEnableBanking<EnableBankingSessionResponse>('/sessions', {
      method: 'POST',
      body: JSON.stringify({ code }),
    });

    if (!sessionResp.session_id) {
      throw new HttpError(502, 'Enable Banking did not return a session_id.');
    }

    const accountUids = (sessionResp.accounts || [])
      .filter((a) => Boolean(a.uid))
      .map((a) => ({
        uid: a.uid!,
        name: a.name || a.account_id?.iban || a.uid!,
        iban: a.account_id?.iban || '',
        currency: a.currency || 'EUR',
      }));

    const consentValidUntil =
      sessionResp.access?.valid_until ||
      pending.consent_valid_until ||
      new Date(Date.now() + 90 * 86400 * 1000).toISOString();

    const aspspName = sessionResp.aspsp?.name || pending.aspsp_name;
    const aspspCountry = sessionResp.aspsp?.country || pending.aspsp_country;

    // Retire any prior expired/active duplicate connections for the same bank
    await supabaseAdmin
      .from('bank_connections')
      .update({ status: 'revoked', updated_at: new Date().toISOString() })
      .eq('user_id', user.id)
      .eq('aspsp_name', aspspName)
      .eq('aspsp_country', aspspCountry)
      .neq('id', pending.id)
      .in('status', ['active', 'expired']);

    const { data: updatedConn, error: updateErr } = await supabaseAdmin
      .from('bank_connections')
      .update({
        aspsp_name: aspspName,
        aspsp_country: aspspCountry,
        session_id: sessionResp.session_id,
        account_uids: accountUids,
        consent_valid_until: consentValidUntil,
        status: 'active',
        updated_at: new Date().toISOString(),
      })
      .eq('id', pending.id)
      .select('*')
      .single();

    if (updateErr || !updatedConn) {
      throw new HttpError(500, `Failed to save active connection: ${updateErr?.message}`);
    }

    // Fetch active category rules and trigger initial 90-day pull
    const { data: rules } = await supabaseAdmin
      .from('category_rules')
      .select('match_pattern, target_category, mark_excluded, priority, active')
      .eq('user_id', user.id)
      .eq('active', true)
      .order('priority', { ascending: true });

    const syncResult = await syncConnectionTransactions(
      supabaseAdmin,
      updatedConn as BankConnectionRow,
      (rules || []) as CategoryRuleRow[],
      90
    );

    return jsonResponse(req, {
      connection: updatedConn,
      synced_count: syncResult.inserted,
    });
  } catch (err) {
    const status = err instanceof HttpError ? err.status : 500;
    const message = err instanceof Error ? err.message : 'Unexpected error';
    return jsonResponse(req, { error: message }, status);
  }
});
