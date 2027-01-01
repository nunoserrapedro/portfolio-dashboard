import {
  BankConnectionRow,
  CategoryRuleRow,
  createServiceClient,
  getCorsHeaders,
  HttpError,
  jsonResponse,
  syncConnectionTransactions,
  verifyOwnerUser,
} from '../_shared/enableBanking.ts';

function isAuthorizedCronRequest(req: Request): boolean {
  const cronSecret = (Deno.env.get('CRON_SYNC_SECRET') || '').trim();
  const headerCron = (req.headers.get('x-cron-secret') || '').trim();
  if (cronSecret && headerCron && headerCron === cronSecret) {
    return true;
  }

  const serviceKey = (Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '').trim();
  const authBearer = (req.headers.get('authorization') || '')
    .replace(/^Bearer\s+/i, '')
    .trim();
  if (serviceKey && authBearer && authBearer === serviceKey) {
    return true;
  }

  return false;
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
    const isCron = isAuthorizedCronRequest(req);

    let scopedUserId: string | null = null;
    if (!isCron) {
      const user = await verifyOwnerUser(req, supabaseAdmin);
      scopedUserId = user.id;
    }

    const body = await req.json().catch(() => ({}));
    const requestedDays = Number(body.days);
    const days =
      Number.isFinite(requestedDays) && requestedDays >= 1 && requestedDays <= 365
        ? Math.floor(requestedDays)
        : 14;

    let query = supabaseAdmin
      .from('bank_connections')
      .select('*')
      .eq('status', 'active');
    if (scopedUserId) {
      query = query.eq('user_id', scopedUserId);
    }

    const { data: connections, error: connErr } = await query;
    if (connErr) {
      throw new HttpError(500, `Failed to load bank_connections: ${connErr.message}`);
    }

    const activeConnections = (connections || []) as BankConnectionRow[];
    const rulesCache = new Map<string, CategoryRuleRow[]>();

    let syncedConnections = 0;
    let insertedTransactions = 0;
    const expiredConnections: string[] = [];
    const errors: Array<{ connection_id: string; bank: string; error: string }> = [];

    const nowMs = Date.now();

    for (const conn of activeConnections) {
      if (conn.consent_valid_until && new Date(conn.consent_valid_until).getTime() < nowMs) {
        await supabaseAdmin
          .from('bank_connections')
          .update({ status: 'expired', updated_at: new Date().toISOString() })
          .eq('id', conn.id);
        expiredConnections.push(`${conn.aspsp_name} (${conn.aspsp_country})`);
        continue;
      }

      let rules = rulesCache.get(conn.user_id);
      if (!rules) {
        const { data: userRules } = await supabaseAdmin
          .from('category_rules')
          .select('match_pattern, target_category, mark_excluded, priority, active')
          .eq('user_id', conn.user_id)
          .eq('active', true)
          .order('priority', { ascending: true });
        rules = (userRules || []) as CategoryRuleRow[];
        rulesCache.set(conn.user_id, rules);
      }

      try {
        const res = await syncConnectionTransactions(supabaseAdmin, conn, rules, days);
        if (res.expired) {
          expiredConnections.push(`${conn.aspsp_name} (${conn.aspsp_country})`);
        } else {
          syncedConnections++;
          insertedTransactions += res.inserted;
        }
      } catch (err) {
        errors.push({
          connection_id: conn.id,
          bank: `${conn.aspsp_name} (${conn.aspsp_country})`,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    return jsonResponse(req, {
      synced_connections: syncedConnections,
      inserted_transactions: insertedTransactions,
      expired_connections: expiredConnections,
      errors,
    });
  } catch (err) {
    const status = err instanceof HttpError ? err.status : 500;
    const message = err instanceof Error ? err.message : 'Unexpected error';
    return jsonResponse(req, { error: message }, status);
  }
});
