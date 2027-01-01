-- ============================================================================
-- Daily Automated Sync Schedule via pg_cron + pg_net
-- Run this once in the Supabase SQL Editor after deploying `eb-sync-transactions`.
-- Replace <PROJECT_REF> and <CRON_SYNC_SECRET> (or your service_role key via Vault).
-- ============================================================================

create extension if not exists pg_cron with schema extensions;
create extension if not exists pg_net with schema extensions;

-- Store secrets safely in Supabase Vault (recommended over hardcoding in cron SQL):
-- select vault.create_secret('https://<PROJECT_REF>.supabase.co', 'project_url');
-- select vault.create_secret('<YOUR_CRON_SYNC_SECRET>', 'cron_sync_secret');

-- Remove previous schedule if re-running
select cron.unschedule('eb-daily-sync-transactions')
where exists (
  select 1 from cron.job where jobname = 'eb-daily-sync-transactions'
);

-- Run every day at 07:15 UTC (07:15 WET / 08:15 WEST Lisbon)
select cron.schedule(
  'eb-daily-sync-transactions',
  '15 7 * * *',
  $$
  select
    net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url')
             || '/functions/v1/eb-sync-transactions',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_sync_secret')
      ),
      body := jsonb_build_object('days', 14)
    ) as request_id;
  $$
);
