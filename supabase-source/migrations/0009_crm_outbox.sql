-- =====================================================================
-- Migration 0009: CRM outbox for Zoho lead sync      (PRD 14.1)
-- Every change of organizations.lead_status (and every new signup)
-- writes a 'pending' row to crm_sync_log with a NO-PHI payload.
-- The crm-sync Edge Function sends pending rows to Zoho (retries x3).
-- Safe to re-run.
-- =====================================================================

alter table crm_sync_log alter column attempts set default 0;
alter table crm_sync_log add column if not exists sent_at timestamptz;
alter table crm_sync_log add column if not exists note text;
create index if not exists crm_sync_log_status on crm_sync_log (status);

-- Business contact + aggregate audit data only. Never PHI.
create or replace function public.build_crm_payload(p_org uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with o as (select * from organizations where id = p_org),
  owner as (
    select p.full_name, p.phone, u.email
    from profiles p join auth.users u on u.id = p.id
    where p.org_id = p_org and p.role = 'practice_owner' order by p.created_at limit 1),
  run as (
    select r.id, r.totals from audit_runs r
    where r.org_id = p_org and r.status = 'complete' order by r.finished_at desc nulls last limit 1),
  ar as (select j.metrics from engine_jobs j join run on run.id = j.run_id where j.engine = 'ar'),
  den as (select j.metrics from engine_jobs j join run on run.id = j.run_id where j.engine = 'denials'),
  top3 as (
    select coalesce(jsonb_agg(t.title), '[]'::jsonb) titles from (
      select f.title from findings f join run on run.id = f.run_id
      order by f.priority_score desc nulls last limit 3) t)
  select jsonb_build_object(
    'org_id', o.id, 'crm_lead_id', o.crm_lead_id, 'lead_status', o.lead_status,
    'contact', jsonb_build_object('full_name', owner.full_name, 'email', owner.email, 'phone', owner.phone),
    'practice', jsonb_build_object('name', o.name, 'specialty', o.specialty, 'provider_count', o.provider_count,
                                   'pm_system', o.pm_system),
    'utm', coalesce(o.utm, '{}'::jsonb),
    'consent', jsonb_build_object('contact', o.contact_consent, 'text', o.contact_consent_text, 'at', o.contact_consent_at),
    'baa_signed_at', (select max(signed_at) from baa_agreements where org_id = p_org),
    'audit', case when run.id is null then null else jsonb_build_object(
        'run_id', run.id,
        'headline_usd', run.totals->'headline_usd',
        'max_denial_rate_pct', (select max((x->>'denial_rate_lines_pct')::numeric)
                                from den, jsonb_array_elements(den.metrics->'by_payer') x),
        'days_in_ar', (select metrics->'days_in_ar' from ar),
        'top_findings', (select titles from top3),
        'report_path', '/app/audits/' || run.id || '/report') end)
  from o left join owner on true left join run on true
$$;
revoke all on function public.build_crm_payload(uuid) from public, anon, authenticated;

create or replace function public.queue_crm_event() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.lead_status is distinct from old.lead_status then
    insert into crm_sync_log (org_id, event, request_summary, status, attempts)
    values (new.id, coalesce(new.lead_status, 'signed_up'), public.build_crm_payload(new.id), 'pending', 0);
  end if;
  return new;
end $$;

drop trigger if exists organizations_crm_event on organizations;
create trigger organizations_crm_event
  after insert or update of lead_status on organizations
  for each row when (not new.is_internal)
  execute function public.queue_crm_event();

-- the signup trigger creates the org BEFORE the owner profile exists, so refresh the
-- pending payload once the owner profile is inserted (contact name/email/phone)
create or replace function public.refresh_crm_payload_on_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.role = 'practice_owner' then
    update crm_sync_log set request_summary = public.build_crm_payload(new.org_id)
    where org_id = new.org_id and status = 'pending';
  end if;
  return new;
end $$;
drop trigger if exists profiles_crm_refresh on profiles;
create trigger profiles_crm_refresh after insert on profiles
  for each row execute function public.refresh_crm_payload_on_profile();

-- let practice users read the sync status of their own org (no PHI in these rows)
drop policy if exists crm_sync_log_member_read on crm_sync_log;
create policy crm_sync_log_member_read on crm_sync_log for select to authenticated
  using (public.is_member(org_id));
grant execute on function public.build_crm_payload(uuid) to service_role;
