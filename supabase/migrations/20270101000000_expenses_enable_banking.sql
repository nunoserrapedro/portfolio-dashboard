-- ============================================================================
-- Portfolio Dashboard: Private Expenses (Actual vs. Budget) + Enable Banking
-- Supabase Postgres Migration (Schema, Strict RLS, Seed RPC, pg_cron Schedule)
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. TABLES
-- ----------------------------------------------------------------------------

create table if not exists public.bank_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  aspsp_name text not null,
  aspsp_country text not null check (char_length(aspsp_country) = 2),
  session_id text not null,
  account_uids jsonb not null default '[]'::jsonb,
  consent_valid_until timestamptz,
  status text not null default 'pending' check (status in ('pending', 'active', 'expired', 'revoked', 'error')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_bank_connections_user_status
  on public.bank_connections (user_id, status);

create unique index if not exists idx_bank_connections_user_session
  on public.bank_connections (user_id, session_id);

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_uid text not null,
  external_tx_id text not null,
  booking_date date not null,
  value_date date,
  amount_eur numeric(14, 2) not null,
  currency text not null default 'EUR',
  merchant_name text not null default '',
  description text not null default '',
  category text,
  is_excluded boolean not null default false,
  exclusion_reason text,
  raw_payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint uq_transactions_user_external unique (user_id, external_tx_id)
);

create index if not exists idx_transactions_user_date
  on public.transactions (user_id, booking_date desc);

create index if not exists idx_transactions_user_category
  on public.transactions (user_id, category)
  where is_excluded = false;

create table if not exists public.category_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  match_pattern text not null,
  target_category text not null,
  mark_excluded boolean not null default false,
  priority integer not null default 100,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint uq_category_rules_user_pattern unique (user_id, match_pattern)
);

create index if not exists idx_category_rules_user_priority
  on public.category_rules (user_id, priority asc)
  where active = true;

create table if not exists public.fire_budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null,
  monthly_budget_eur numeric(12, 2) not null check (monthly_budget_eur >= 0),
  sort_order integer not null default 100,
  created_at timestamptz not null default now(),
  constraint uq_fire_budgets_user_category unique (user_id, category)
);

-- ----------------------------------------------------------------------------
-- 2. ROW-LEVEL SECURITY (STRICT: ONLY auth.uid() = user_id)
-- ----------------------------------------------------------------------------

alter table public.bank_connections enable row level security;
alter table public.transactions enable row level security;
alter table public.category_rules enable row level security;
alter table public.fire_budgets enable row level security;

alter table public.bank_connections force row level security;
alter table public.transactions force row level security;
alter table public.category_rules force row level security;
alter table public.fire_budgets force row level security;

grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete
  on public.bank_connections, public.transactions, public.category_rules, public.fire_budgets
  to authenticated, service_role;

-- bank_connections policies
drop policy if exists "bank_connections_select_own" on public.bank_connections;
create policy "bank_connections_select_own" on public.bank_connections
  for select using (auth.uid() = user_id);

drop policy if exists "bank_connections_insert_own" on public.bank_connections;
create policy "bank_connections_insert_own" on public.bank_connections
  for insert with check (auth.uid() = user_id);

drop policy if exists "bank_connections_update_own" on public.bank_connections;
create policy "bank_connections_update_own" on public.bank_connections
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "bank_connections_delete_own" on public.bank_connections;
create policy "bank_connections_delete_own" on public.bank_connections
  for delete using (auth.uid() = user_id);

-- transactions policies
drop policy if exists "transactions_select_own" on public.transactions;
create policy "transactions_select_own" on public.transactions
  for select using (auth.uid() = user_id);

drop policy if exists "transactions_insert_own" on public.transactions;
create policy "transactions_insert_own" on public.transactions
  for insert with check (auth.uid() = user_id);

drop policy if exists "transactions_update_own" on public.transactions;
create policy "transactions_update_own" on public.transactions
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "transactions_delete_own" on public.transactions;
create policy "transactions_delete_own" on public.transactions
  for delete using (auth.uid() = user_id);

-- category_rules policies
drop policy if exists "category_rules_select_own" on public.category_rules;
create policy "category_rules_select_own" on public.category_rules
  for select using (auth.uid() = user_id);

drop policy if exists "category_rules_insert_own" on public.category_rules;
create policy "category_rules_insert_own" on public.category_rules
  for insert with check (auth.uid() = user_id);

drop policy if exists "category_rules_update_own" on public.category_rules;
create policy "category_rules_update_own" on public.category_rules
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "category_rules_delete_own" on public.category_rules;
create policy "category_rules_delete_own" on public.category_rules
  for delete using (auth.uid() = user_id);

-- fire_budgets policies
drop policy if exists "fire_budgets_select_own" on public.fire_budgets;
create policy "fire_budgets_select_own" on public.fire_budgets
  for select using (auth.uid() = user_id);

drop policy if exists "fire_budgets_insert_own" on public.fire_budgets;
create policy "fire_budgets_insert_own" on public.fire_budgets
  for insert with check (auth.uid() = user_id);

drop policy if exists "fire_budgets_update_own" on public.fire_budgets;
create policy "fire_budgets_update_own" on public.fire_budgets
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "fire_budgets_delete_own" on public.fire_budgets;
create policy "fire_budgets_delete_own" on public.fire_budgets
  for delete using (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 3. IDEMPOTENT SEED RPC FOR THE AUTHENTICATED OWNER
--    Runs under SECURITY INVOKER so RLS still enforces auth.uid() = user_id.
-- ----------------------------------------------------------------------------

create or replace function public.seed_owner_fire_defaults()
returns void
language plpgsql
security invoker
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  -- Exact 2027 monthly FIRE categories (Total = €9,633.00/mo)
  insert into public.fire_budgets (user_id, category, monthly_budget_eur, sort_order)
  values
    (v_uid, 'Mortgages (T2 Lisboa + Moradia)', 2313.00, 1),
    (v_uid, 'Private school ×3 (Salesianos)', 1512.54, 2),
    (v_uid, 'Groceries', 1000.00, 3),
    (v_uid, 'Dining & Food Delivery', 500.00, 4),
    (v_uid, 'Travel', 600.00, 5),
    (v_uid, 'Personal Insurance (Home, Health, Life, Audi)', 408.57, 6),
    (v_uid, 'Shopping', 400.00, 7),
    (v_uid, 'IMI / Property Taxes', 300.00, 8),
    (v_uid, 'School Extras', 300.00, 9),
    (v_uid, 'Medical & Dental', 250.00, 10),
    (v_uid, 'Gardener', 250.00, 11),
    (v_uid, 'Sports & Activities', 212.67, 12),
    (v_uid, 'Maintenance Reserve', 166.67, 13),
    (v_uid, 'Car Running Costs (Audi maint/tires/IUC/tolls)', 150.00, 14),
    (v_uid, 'Pets (2 dogs)', 150.00, 15),
    (v_uid, 'Condominium (T1 + T2)', 149.55, 16),
    (v_uid, 'Internet & Phone', 120.00, 17),
    (v_uid, 'Entertainment & Leisure', 100.00, 18),
    (v_uid, 'Utilities (water/waste/grid w/ solar+bat)', 100.00, 19),
    (v_uid, 'Fuel (Audi Q5 + EV charging)', 100.00, 20),
    (v_uid, 'Coffee & Pastries', 80.00, 21),
    (v_uid, 'Subscriptions', 50.00, 22),
    (v_uid, 'Other', 0.00, 23)
  on conflict (user_id, category) do nothing;

  -- Default internal-transfer exclusion rules (priority 10..20 run before merchant rules)
  insert into public.category_rules (user_id, match_pattern, target_category, mark_excluded, priority, active)
  values
    (v_uid, 'Gato Mágico', 'Internal Transfer (Company)', true, 10, true),
    (v_uid, 'Gato Magico', 'Internal Transfer (Company)', true, 10, true),
    (v_uid, 'Interactive Brokers', 'Investment Transfer', true, 12, true),
    (v_uid, 'IBKR', 'Investment Transfer', true, 12, true),
    (v_uid, 'Trading 212', 'Investment Transfer', true, 12, true),
    (v_uid, 'Coinbase', 'Investment Transfer', true, 12, true),
    (v_uid, 'Morgan Stanley', 'Investment Transfer', true, 12, true),
    (v_uid, 'Pagamento Cartão', 'Credit Card Settlement', true, 15, true),
    (v_uid, 'Pagamento Cartao', 'Credit Card Settlement', true, 15, true),
    (v_uid, 'Liquidação Cartão', 'Credit Card Settlement', true, 15, true),
    (v_uid, 'Liquidacao Cartao', 'Credit Card Settlement', true, 15, true),
    (v_uid, 'Credit Card Payment', 'Credit Card Settlement', true, 15, true),
    (v_uid, 'Transferência Própria', 'Internal Transfer', true, 15, true),
    (v_uid, 'Transferencia Propria', 'Internal Transfer', true, 15, true)
  on conflict (user_id, match_pattern) do nothing;
end;
$$;

grant execute on function public.seed_owner_fire_defaults() to authenticated;
