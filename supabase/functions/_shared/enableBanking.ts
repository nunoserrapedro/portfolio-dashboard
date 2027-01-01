import { createClient, SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

export const ENABLE_BANKING_API = 'https://api.enablebanking.com';

const ALLOWED_ORIGINS = new Set([
  'https://nunoserrapedro.github.io',
  'http://localhost:5173',
  'http://localhost:4173',
]);

export function getCorsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('origin') || '';
  const allowOrigin = ALLOWED_ORIGINS.has(origin)
    ? origin
    : 'https://nunoserrapedro.github.io';
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers':
      'authorization, x-client-info, apikey, content-type, x-cron-secret',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}

export function jsonResponse(
  req: Request,
  body: unknown,
  status = 200
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...getCorsHeaders(req),
      'Content-Type': 'application/json',
    },
  });
}

export function createServiceClient(): SupabaseClient {
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function verifyOwnerUser(
  req: Request,
  supabaseAdmin: SupabaseClient
): Promise<{ id: string; email?: string }> {
  const authHeader = req.headers.get('authorization') || '';
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!token) {
    throw new HttpError(401, 'Missing Authorization bearer token.');
  }

  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data.user) {
    throw new HttpError(401, 'Invalid or expired Supabase session.');
  }

  const ownerUid = (Deno.env.get('OWNER_USER_ID') || '').trim();
  if (ownerUid && data.user.id !== ownerUid) {
    throw new HttpError(403, 'Access restricted to dashboard owner.');
  }

  return { id: data.user.id, email: data.user.email };
}

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlEncodeJson(obj: unknown): string {
  return base64UrlEncode(new TextEncoder().encode(JSON.stringify(obj)));
}

function pemToArrayBuffer(pemRaw: string): ArrayBuffer {
  const normalized = pemRaw.replace(/\\n/g, '\n').trim();
  if (normalized.includes('BEGIN RSA PRIVATE KEY')) {
    throw new Error(
      'ENABLE_BANKING_PRIVATE_KEY is PKCS#1 (BEGIN RSA PRIVATE KEY). Convert to PKCS#8 with: openssl pkcs8 -topk8 -inform PEM -outform PEM -nocrypt -in key.pem -out key_pkcs8.pem'
    );
  }
  const b64 = normalized
    .replace(/-----BEGIN PRIVATE KEY-----/g, '')
    .replace(/-----END PRIVATE KEY-----/g, '')
    .replace(/\s+/g, '');
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export async function createEnableBankingJwt(): Promise<string> {
  const appId = (Deno.env.get('ENABLE_BANKING_APP_ID') || '').trim();
  const privateKeyPem = Deno.env.get('ENABLE_BANKING_PRIVATE_KEY') || '';
  if (!appId || !privateKeyPem) {
    throw new Error(
      'Missing ENABLE_BANKING_APP_ID or ENABLE_BANKING_PRIVATE_KEY secret.'
    );
  }

  const keyData = pemToArrayBuffer(privateKeyPem);
  const cryptoKey = await crypto.subtle.importKey(
    'pkcs8',
    keyData,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncodeJson({
    typ: 'JWT',
    alg: 'RS256',
    kid: appId,
  });
  const payload = base64UrlEncodeJson({
    iss: 'enablebanking.com',
    aud: 'api.enablebanking.com',
    iat: now,
    exp: now + 3600,
  });

  const signingInput = `${header}.${payload}`;
  const sigBuf = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    cryptoKey,
    new TextEncoder().encode(signingInput)
  );
  const sig = base64UrlEncode(new Uint8Array(sigBuf));
  return `${signingInput}.${sig}`;
}

export async function callEnableBanking<T = unknown>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const jwt = await createEnableBankingJwt();
  const headers = new Headers(init.headers || {});
  headers.set('Authorization', `Bearer ${jwt}`);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${ENABLE_BANKING_API}${path}`, {
    ...init,
    headers,
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new HttpError(
      res.status,
      `Enable Banking API (${res.status}): ${errText || res.statusText}`
    );
  }
  return (await res.json()) as T;
}

export interface CategoryRuleRow {
  match_pattern: string;
  target_category: string;
  mark_excluded: boolean;
  priority: number;
  active: boolean;
}

export interface BankConnectionRow {
  id: string;
  user_id: string;
  aspsp_name: string;
  aspsp_country: string;
  session_id: string;
  account_uids: Array<string | { uid: string; name?: string; iban?: string; currency?: string }>;
  consent_valid_until: string | null;
  status: string;
}

export function matchCategoryRule(
  merchantName: string,
  description: string,
  rules: CategoryRuleRow[]
): { category: string | null; is_excluded: boolean; exclusion_reason: string | null } {
  const haystack = `${merchantName} ${description}`.trim();
  const lowerHaystack = haystack.toLowerCase();

  for (const rule of rules) {
    if (!rule.active || !rule.match_pattern) continue;
    const pat = rule.match_pattern.trim();
    let matched = false;

    if (pat.startsWith('/') && pat.endsWith('/') && pat.length > 2) {
      try {
        matched = new RegExp(pat.slice(1, -1), 'i').test(haystack);
      } catch {
        matched = false;
      }
    } else if (pat.toLowerCase().startsWith('regex:')) {
      try {
        matched = new RegExp(pat.slice(6), 'i').test(haystack);
      } catch {
        matched = false;
      }
    } else {
      matched = lowerHaystack.includes(pat.toLowerCase());
    }

    if (matched) {
      return {
        category: rule.mark_excluded ? null : rule.target_category,
        is_excluded: rule.mark_excluded,
        exclusion_reason: rule.mark_excluded ? rule.target_category : null,
      };
    }
  }

  return { category: null, is_excluded: false, exclusion_reason: null };
}

interface EnableBankingTransaction {
  entry_reference?: string;
  transaction_id?: string;
  transaction_date?: string;
  booking_date?: string;
  value_date?: string;
  credit_debit_indicator?: 'DBIT' | 'CRDT' | string;
  transaction_amount?: { amount?: string | number; currency?: string };
  creditor?: { name?: string };
  debtor?: { name?: string };
  remittance_information?: string[];
  note?: string;
  bank_transaction_code?: { description?: string };
}

interface EnableBankingTxResponse {
  transactions?: EnableBankingTransaction[];
  continuation_key?: string;
}

async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(input)
  );
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 32);
}

export async function syncConnectionTransactions(
  supabaseAdmin: SupabaseClient,
  connection: BankConnectionRow,
  rules: CategoryRuleRow[],
  days = 14
): Promise<{ inserted: number; expired: boolean }> {
  const dateFrom = new Date(Date.now() - days * 86400 * 1000)
    .toISOString()
    .slice(0, 10);

  const accountEntries = Array.isArray(connection.account_uids)
    ? connection.account_uids
    : [];
  const uids = accountEntries
    .map((entry) => (typeof entry === 'string' ? entry : entry?.uid))
    .filter((uid): uid is string => Boolean(uid));

  let totalInserted = 0;

  for (const uid of uids) {
    let continuationKey: string | undefined = undefined;
    let pages = 0;

    while (pages < 15) {
      pages++;
      const qs = new URLSearchParams({ date_from: dateFrom });
      if (continuationKey) qs.set('continuation_key', continuationKey);

      let resp: EnableBankingTxResponse;
      try {
        resp = await callEnableBanking<EnableBankingTxResponse>(
          `/accounts/${encodeURIComponent(uid)}/transactions?${qs.toString()}`,
          { method: 'GET' }
        );
      } catch (err) {
        if (err instanceof HttpError && [401, 403, 410].includes(err.status)) {
          await supabaseAdmin
            .from('bank_connections')
            .update({ status: 'expired', updated_at: new Date().toISOString() })
            .eq('id', connection.id);
          return { inserted: totalInserted, expired: true };
        }
        throw err;
      }

      const txList = resp.transactions || [];
      if (txList.length > 0) {
        const rows = [];
        for (const tx of txList) {
          const rawTxDate = tx.transaction_date?.slice(0, 10);
          const rawValDate = tx.value_date?.slice(0, 10);
          const rawBookDate = tx.booking_date?.slice(0, 10);
          const expenseDate = rawTxDate || rawValDate || rawBookDate;
          if (!expenseDate) continue;

          const rawAmount = Number(tx.transaction_amount?.amount ?? 0);
          if (!Number.isFinite(rawAmount)) continue;
          const isDebit = tx.credit_debit_indicator === 'DBIT';
          const isCredit = tx.credit_debit_indicator === 'CRDT';
          let signedAmount = rawAmount;
          if (isDebit) signedAmount = -Math.abs(rawAmount);
          else if (isCredit) signedAmount = Math.abs(rawAmount);

          const currency = (tx.transaction_amount?.currency || 'EUR').toUpperCase();
          const merchantName = (
            (signedAmount < 0 ? tx.creditor?.name : tx.debtor?.name) ||
            tx.creditor?.name ||
            tx.debtor?.name ||
            ''
          ).trim();

          const description = (
            (Array.isArray(tx.remittance_information)
              ? tx.remittance_information.filter(Boolean).join(' · ')
              : '') ||
            tx.note ||
            tx.bank_transaction_code?.description ||
            ''
          ).trim();

          const externalId =
            tx.entry_reference ||
            tx.transaction_id ||
            `eb_${await sha256Hex(
              `${uid}|${expenseDate}|${signedAmount}|${currency}|${merchantName}|${description}`
            )}`;

          const matched = matchCategoryRule(merchantName, description, rules);

          rows.push({
            user_id: connection.user_id,
            account_uid: uid,
            external_tx_id: externalId,
            booking_date: expenseDate,
            value_date: rawValDate || expenseDate,
            amount_eur: Number(signedAmount.toFixed(2)),
            currency,
            merchant_name: merchantName || description.slice(0, 60) || 'Unknown Merchant',
            description,
            category: matched.category,
            is_excluded: matched.is_excluded,
            exclusion_reason: matched.exclusion_reason,
            raw_payload: tx,
          });
        }

        if (rows.length > 0) {
          // ignoreDuplicates preserves manual category overrides on already-synced transactions
          const { data: upserted, error: upsertErr } = await supabaseAdmin
            .from('transactions')
            .upsert(rows, {
              onConflict: 'user_id,external_tx_id',
              ignoreDuplicates: true,
            })
            .select('id');

          if (upsertErr) {
            throw new Error(`Supabase upsert error: ${upsertErr.message}`);
          }
          totalInserted += upserted?.length || 0;
        }
      }

      if (!resp.continuation_key) break;
      continuationKey = resp.continuation_key;
    }
  }

  return { inserted: totalInserted, expired: false };
}
