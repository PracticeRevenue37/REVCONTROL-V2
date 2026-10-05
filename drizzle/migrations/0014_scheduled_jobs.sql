create extension if not exists pg_cron;
create extension if not exists pg_net;

create schema if not exists app_private;
revoke all on schema app_private from public, anon, authenticated;
create table if not exists app_private.cron_config (id int primary key default 1 check (id = 1), token text not null);
revoke all on app_private.cron_config from public, anon, authenticated;
insert into app_private.cron_config (id, token)
  values (1, encode(extensions.gen_random_bytes(32), 'hex')) on conflict (id) do nothing;

create or replace function public.cron_token_ok(p_token text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(p_token = (select token from app_private.cron_config where id = 1), false)
$$;
revoke all on function public.cron_token_ok(text) from public, anon, authenticated;
grant execute on function public.cron_token_ok(text) to service_role;

create or replace function public.call_app_job(p_job text) returns bigint
language sql security definer set search_path = public as $$
  select net.http_post(
    url := 'https://project--51e0241f-fb2f-410b-8ec9-c7580831a3bf.lovable.app/api/public/cron/' || p_job,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization',
      'Bearer ' || (select token from app_private.cron_config where id = 1)),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000)
$$;
revoke all on function public.call_app_job(text) from public, anon, authenticated;