-- =====================================================================
-- Migration 0015: scheduled jobs (pg_cron + pg_net)       (PRD 5, 13.3, 14, 18.3)
--
-- BEFORE running this file, store two secrets in Vault (SQL Editor):
--   select vault.create_secret('https://<project-ref>.supabase.co', 'project_url');
--   select vault.create_secret('<service_role key>', 'service_role_key');
-- (Dashboard -> Project Settings -> API shows both values.)
--
-- Jobs:
--   every 5 min : send queued emails, push CRM outbox, send ad conversions, resume stuck audit runs
--   hourly      : upload reminders, admin alerts, retention purge, approved deletions, re-audit reminders
--   monthly     : refresh the OIG LEIE exclusion list
-- Safe to re-run.
-- =====================================================================
create extension if not exists pg_cron;
create extension if not exists pg_net;

create or replace function public.call_edge_function(p_name text, p_body jsonb) returns bigint
language sql security definer set search_path = public as $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/' || p_name,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization',
               'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key')),
    body := p_body,
    timeout_milliseconds := 10000)
$$;
revoke all on function public.call_edge_function(text, jsonb) from public, anon, authenticated;

select cron.unschedule(jobname) from cron.job where jobname in ('rcm-every-5-min', 'rcm-hourly', 'rcm-monthly-leie');
select cron.schedule('rcm-every-5-min', '*/5 * * * *', $$ select public.call_edge_function('daily-jobs', '{"action":"frequent"}') $$);
select cron.schedule('rcm-hourly', '17 * * * *', $$ select public.call_edge_function('daily-jobs', '{"action":"hourly"}') $$);
select cron.schedule('rcm-monthly-leie', '0 7 3 * *', $$ select public.call_edge_function('refresh-reference', '{"dataset":"leie"}') $$);
