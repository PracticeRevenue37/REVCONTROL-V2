-- =====================================================================
-- Migration 0014: server-side ad conversion events            (PRD 13.6)
--
-- lead_submitted, baa_signed, report_delivered and tier2_requested are
-- queued here and sent by daily-jobs to Meta Conversions API and/or GA4
-- Measurement Protocol, ONLY when the visitor accepted ad cookies on the
-- marketing site. Only a SHA-256 hash of the email, the event name and ad
-- click IDs leave the system: never practice data, file contents or PHI.
-- Safe to re-run.
-- =====================================================================

create table if not exists conversion_events (
  id bigserial primary key,
  org_id uuid not null references organizations(id) on delete cascade,
  event text not null check (event in ('lead_submitted','baa_signed','report_delivered','tier2_requested')),
  dedupe_key text unique not null,
  status text not null default 'pending' check (status in ('pending','sent','skipped','failed')),
  attempts int not null default 0,
  error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index if not exists conversion_events_pending_idx on conversion_events (status) where status in ('pending','failed');
alter table conversion_events enable row level security;
drop policy if exists conversion_events_read on conversion_events;
create policy conversion_events_read on conversion_events for select using (public.is_admin());
grant all on conversion_events to service_role;
grant usage, select on sequence conversion_events_id_seq to service_role;

create or replace function public.queue_conversion(p_org uuid, p_event text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_org is null or p_org in ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002') then return; end if;
  insert into conversion_events (org_id, event, dedupe_key) values (p_org, p_event, p_event || ':' || p_org)
  on conflict (dedupe_key) do nothing;
end $$;

-- what the sender needs for one event; email is returned in clear only to the service role, which hashes it
create or replace function public.conversion_payload(p_id bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', c.id, 'event', c.event, 'event_time', extract(epoch from c.created_at)::bigint,
    'email', lower(trim(public.owner_email(c.org_id))), 'consent', coalesce(o.utm->>'ad_consent', 'no') = 'yes',
    'gclid', o.utm->>'gclid', 'fbclid', o.utm->>'fbclid', 'msclkid', o.utm->>'msclkid',
    'utm_source', o.utm->>'utm_source', 'utm_campaign', o.utm->>'utm_campaign', 'captured_at', o.utm->>'captured_at')
  from conversion_events c join organizations o on o.id = c.org_id where c.id = p_id
$$;

create or replace function public.conversion_on_profile() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.role = 'practice_owner' then perform public.queue_conversion(new.org_id, 'lead_submitted'); end if;
  return new;
end $$;
drop trigger if exists profiles_conversion on profiles;
create trigger profiles_conversion after insert on profiles for each row execute function public.conversion_on_profile();

create or replace function public.conversion_on_baa() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.queue_conversion(new.org_id, 'baa_signed');
  return new;
end $$;
drop trigger if exists baa_conversion on baa_agreements;
create trigger baa_conversion after insert on baa_agreements for each row execute function public.conversion_on_baa();

create or replace function public.conversion_on_report() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.published_at is not null and (tg_op = 'INSERT' or old.published_at is null)
     and (select tier from audit_runs where id = new.run_id) = 1 then
    perform public.queue_conversion(new.org_id, 'report_delivered');
  end if;
  return new;
end $$;
drop trigger if exists reports_conversion on reports;
create trigger reports_conversion after insert or update of published_at on reports for each row execute function public.conversion_on_report();

create or replace function public.conversion_on_tier2() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.tier = 2 and new.baseline_run_id is null then perform public.queue_conversion(new.org_id, 'tier2_requested'); end if;
  return new;
end $$;
drop trigger if exists runs_conversion on audit_runs;
create trigger runs_conversion after insert on audit_runs for each row execute function public.conversion_on_tier2();

revoke all on function public.queue_conversion(uuid, text) from public, anon, authenticated;
revoke all on function public.conversion_payload(bigint) from public, anon, authenticated;
grant execute on function public.conversion_payload(bigint) to service_role;
