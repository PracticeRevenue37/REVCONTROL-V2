-- =====================================================================
-- Migration 0013: internal admin, team invites, MFA for staff, email
-- outbox, deletion + retention, reference-data tracking
--   (PRD 3, 12.2 Settings, 12.3 Admin, 13.2, 13.3, 14.3, 14.4, 18.3, 18.4)
-- Safe to re-run.
-- =====================================================================

-- ---------- MFA required for coder / sales / admin (PRD 5, 13.2) -----------
insert into engine_settings (key, value, description) values
 ('security.require_mfa_internal', 'true', 'Internal roles must sign in with MFA (aal2) to access client data')
on conflict (key) do nothing;

create or replace function public.internal_aal_ok() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(auth.jwt()->>'aal', 'aal1') = 'aal2'
      or coalesce((select value #>> '{}' from engine_settings where key = 'security.require_mfa_internal'), 'true') <> 'true'
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'admin' from profiles where id = auth.uid()), false) and public.internal_aal_ok()
$$;

create or replace function public.is_internal_reviewer() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role in ('coder','admin') from profiles where id = auth.uid()), false) and public.internal_aal_ok()
$$;

create or replace function public.is_member(target_org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles p where p.id = auth.uid() and p.org_id = target_org
                   and p.role in ('practice_owner','practice_member'))
      or (public.internal_aal_ok() and (
            exists (select 1 from org_assignments a where a.user_id = auth.uid() and a.org_id = target_org)
         or exists (select 1 from profiles p where p.id = auth.uid() and p.role = 'admin')
         or exists (select 1 from profiles p where p.id = auth.uid() and p.org_id = target_org)));
$$;

-- who am I (drives routing and MFA screens in the app)
create or replace function public.my_context() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('user_id', p.id, 'full_name', p.full_name, 'role', p.role, 'org_id', p.org_id,
    'org_name', o.name, 'is_internal', coalesce(o.is_internal, false),
    'mfa_required', p.role in ('coder','sales','admin')
                    and coalesce((select value #>> '{}' from engine_settings where key = 'security.require_mfa_internal'), 'true') = 'true',
    'aal', coalesce(auth.jwt()->>'aal', 'aal1'))
  from profiles p join organizations o on o.id = p.org_id where p.id = auth.uid()
$$;

-- ---------- team invites (practice) ----------------------------------------
-- The manage-users Edge Function creates the invitation (random token, only its hash stored)
create or replace function public.handle_new_signup()
returns trigger language plpgsql security definer set search_path = public as $$
declare meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb); new_org_id uuid; inv record;
begin
  -- invited teammate: token must match an open invitation for this email
  if coalesce(meta->>'invite_token', '') <> '' then
    select * into inv from invitations
     where token_hash = encode(extensions.digest(meta->>'invite_token', 'sha256'), 'hex')
       and accepted_at is null and expires_at > now() and lower(email) = lower(new.email);
    if inv is null then raise exception 'This invitation is invalid or has expired'; end if;
    insert into profiles (id, org_id, full_name, phone, role)
    values (new.id, inv.org_id, meta->>'full_name', meta->>'phone', inv.role);
    update invitations set accepted_at = now() where id = inv.id;
    return new;
  end if;
  -- internal staff are created by manage-users (profile inserted there); roles are never taken from metadata
  if coalesce(meta->>'practice_name', '') = '' then return new; end if;

  insert into organizations (name, specialty, pm_system, provider_count, utm, lead_status,
    terms_accepted_at, contact_consent, contact_consent_text, contact_consent_at, contact_consent_ip)
  values (meta->>'practice_name', meta->>'specialty', meta->>'pm_system', nullif(meta->>'provider_count', '')::int,
    meta->'utm', 'signed_up',
    case when (meta->>'terms_accepted')::boolean then now() end,
    coalesce((meta->>'contact_consent')::boolean, false), meta->>'contact_consent_text',
    case when (meta->>'contact_consent')::boolean then now() end,
    (select nullif(trim(split_part(coalesce(current_setting('request.headers', true)::json->>'x-forwarded-for', ''), ',', 1)), '')::inet))
  returning id into new_org_id;

  insert into profiles (id, org_id, full_name, phone, role)
  values (new.id, new_org_id, meta->>'full_name', meta->>'phone', 'practice_owner');
  return new;
exception when invalid_text_representation then
  -- bad IP header: retry without it
  insert into organizations (name, specialty, pm_system, provider_count, utm, lead_status, terms_accepted_at,
    contact_consent, contact_consent_text, contact_consent_at)
  values (meta->>'practice_name', meta->>'specialty', meta->>'pm_system', nullif(meta->>'provider_count', '')::int,
    meta->'utm', 'signed_up', case when (meta->>'terms_accepted')::boolean then now() end,
    coalesce((meta->>'contact_consent')::boolean, false), meta->>'contact_consent_text',
    case when (meta->>'contact_consent')::boolean then now() end)
  returning id into new_org_id;
  insert into profiles (id, org_id, full_name, phone, role)
  values (new.id, new_org_id, meta->>'full_name', meta->>'phone', 'practice_owner');
  return new;
end $$;

-- accept page shows who invited you (token checked, nothing else exposed)
create or replace function public.invitation_info(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('org_name', o.name, 'email', i.email, 'role', i.role)
  from invitations i join organizations o on o.id = i.org_id
  where i.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') and i.accepted_at is null and i.expires_at > now()
$$;

create or replace function public.list_team() returns table (user_id uuid, full_name text, email text, role app_role, created_at timestamptz,
  pending boolean, invitation_id uuid)
language sql stable security definer set search_path = public as $$
  select p.id, p.full_name, u.email::text, p.role, p.created_at, false, null::uuid
  from profiles p join auth.users u on u.id = p.id where p.org_id = public.my_org_id() and public.is_practice_user(p.org_id)
  union all
  select null, null, i.email, i.role, null, true, i.id from invitations i
  where i.org_id = public.my_org_id() and i.accepted_at is null and i.expires_at > now() and public.is_org_owner(i.org_id)
  order by 6, 2
$$;

create or replace function public.remove_team_member(p_user uuid, p_invitation uuid default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_org uuid := public.my_org_id();
begin
  if not public.is_org_owner(v_org) then raise exception 'Only the practice owner can manage the team'; end if;
  if p_invitation is not null then delete from invitations where id = p_invitation and org_id = v_org; return; end if;
  if p_user = auth.uid() then raise exception 'You cannot remove yourself'; end if;
  if not exists (select 1 from profiles where id = p_user and org_id = v_org) then raise exception 'Not a member of your practice'; end if;
  -- the login stays but loses all access (moves to a closed org)
  update profiles set role = 'practice_member', org_id = '00000000-0000-0000-0000-000000000002' where id = p_user;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), v_org, 'remove_member', 'profiles', p_user);
end $$;
insert into organizations (id, name, is_internal, lead_status)
values ('00000000-0000-0000-0000-000000000002', 'Removed users (no access)', true, null) on conflict (id) do nothing;

-- ---------- email outbox (PRD 14.3: links only, never PHI or dollar details) ----
create table if not exists email_outbox (
  id bigserial primary key,
  org_id uuid references organizations(id) on delete cascade,
  to_email text not null,
  template text not null,
  data jsonb default '{}',
  dedupe_key text unique,
  status text not null default 'pending' check (status in ('pending','sent','skipped','failed')),
  attempts int default 0,
  error text,
  created_at timestamptz default now(),
  sent_at timestamptz
);
alter table email_outbox enable row level security;
drop policy if exists email_outbox_read on email_outbox;
create policy email_outbox_read on email_outbox for select to authenticated using (public.is_admin());

create or replace function public.owner_email(p_org uuid) returns text
language sql stable security definer set search_path = public as $$
  select u.email::text from profiles p join auth.users u on u.id = p.id
  where p.org_id = p_org and p.role = 'practice_owner' order by p.created_at limit 1
$$;

-- booking webhook: which practice does this invitee email belong to?
create or replace function public.org_for_owner_email(p_email text) returns uuid
language sql stable security definer set search_path = public as $$
  select p.org_id from profiles p join auth.users u on u.id = p.id
  where lower(u.email) = lower(p_email) and p.role in ('practice_owner','practice_member') order by p.created_at limit 1
$$;

create or replace function public.queue_email(p_org uuid, p_template text, p_data jsonb, p_dedupe text default null,
                                              p_to text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_to text := coalesce(p_to, public.owner_email(p_org));
begin
  if v_to is null then return; end if;
  insert into email_outbox (org_id, to_email, template, data, dedupe_key)
  values (p_org, v_to, p_template, coalesce(p_data, '{}') || jsonb_build_object('practice',
          (select name from organizations where id = p_org)), p_dedupe)
  on conflict (dedupe_key) do nothing;
end $$;

create or replace function public.email_on_profile() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.role = 'practice_owner' then
    perform public.queue_email(new.org_id, 'welcome', '{"path": "/app/onboarding"}', 'welcome:' || new.id,
                               (select email from auth.users where id = new.id));
  end if;
  return new;
end $$;
drop trigger if exists profiles_email_welcome on profiles;
create trigger profiles_email_welcome after insert on profiles for each row execute function public.email_on_profile();

create or replace function public.email_on_baa() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.queue_email(new.org_id, 'baa_signed', jsonb_build_object('path', '/app/baa', 'version', new.baa_version,
    'signed_at', new.signed_at, 'signer', new.signer_name), 'baa:' || new.id);
  return new;
end $$;
drop trigger if exists baa_email on baa_agreements;
create trigger baa_email after insert on baa_agreements for each row execute function public.email_on_baa();

create or replace function public.email_on_file() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status in ('needs_mapping','failed') and new.status is distinct from old.status and new.parent_file_id is null then
    perform public.queue_email(new.org_id, 'upload_problem', jsonb_build_object('path',
      case when new.status = 'needs_mapping' then '/app/upload/' || new.id || '/map' else '/app/upload' end,
      'status', new.status), 'file:' || new.id || ':' || new.status);
  end if;
  return new;
end $$;
drop trigger if exists files_email on files;
create trigger files_email after update of status on files for each row execute function public.email_on_file();

create or replace function public.email_on_report() returns trigger language plpgsql security definer set search_path = public as $$
declare v_tier int;
begin
  if new.published_at is not null and (tg_op = 'INSERT' or old.published_at is null) then
    select tier into v_tier from audit_runs where id = new.run_id;
    perform public.queue_email(new.org_id, case when v_tier = 2 then 'tier2_report_ready' else 'report_ready' end,
      jsonb_build_object('path', '/app/audits/' || new.run_id || '/report'), 'report:' || new.run_id);
  end if;
  return new;
end $$;
drop trigger if exists reports_email on reports;
create trigger reports_email after insert or update of published_at on reports for each row execute function public.email_on_report();

create or replace function public.email_on_sample() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.tier = 2 and new.status = 'awaiting_notes' then
    perform public.queue_email(new.org_id, 'sample_ready', jsonb_build_object('path', '/app/audits/' || new.id || '/sample'),
                               'sample:' || new.id);
  end if;
  return new;
end $$;
drop trigger if exists runs_email_sample on audit_runs;
create trigger runs_email_sample after insert on audit_runs for each row execute function public.email_on_sample();

-- ---------- CRM payload: meeting time + Tier 2 totals (PRD 14.1) ------------
create or replace function public.build_crm_payload(p_org uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with o as (select * from organizations where id = p_org),
  owner as (
    select p.full_name, p.phone, u.email
    from profiles p join auth.users u on u.id = p.id
    where p.org_id = p_org and p.role = 'practice_owner' order by p.created_at limit 1),
  run as (
    select r.id, r.totals from audit_runs r
    where r.org_id = p_org and r.tier = 1 and r.status = 'complete' order by r.finished_at desc nulls last limit 1),
  t2 as (
    select r.id, r.totals, r.status from audit_runs r where r.org_id = p_org and r.tier = 2 order by r.created_at desc limit 1),
  ar as (select j.metrics from engine_jobs j join run on run.id = j.run_id where j.engine = 'ar'),
  den as (select j.metrics from engine_jobs j join run on run.id = j.run_id where j.engine = 'denials'),
  top3 as (
    select coalesce(jsonb_agg(t.title), '[]'::jsonb) titles from (
      select f.title from findings f join run on run.id = f.run_id
      where not (f.engine = 'exclusion' and f.category = 'pending_review')
      order by f.priority_score desc nulls last limit 3) t)
  select jsonb_build_object(
    'org_id', o.id, 'crm_lead_id', o.crm_lead_id, 'lead_status', o.lead_status,
    'contact', jsonb_build_object('full_name', owner.full_name, 'email', owner.email, 'phone', owner.phone),
    'practice', jsonb_build_object('name', o.name, 'specialty', o.specialty, 'provider_count', o.provider_count,
                                   'pm_system', o.pm_system),
    'utm', coalesce(o.utm, '{}'::jsonb),
    'consent', jsonb_build_object('contact', o.contact_consent, 'text', o.contact_consent_text, 'at', o.contact_consent_at,
                                  'ip', host(o.contact_consent_ip)),
    'baa_signed_at', (select max(signed_at) from baa_agreements where org_id = p_org),
    'call_booked_at', o.call_booked_at,
    'audit', case when run.id is null then null else jsonb_build_object(
        'run_id', run.id,
        'headline_usd', run.totals->'headline_usd',
        'max_denial_rate_pct', (select max((x->>'denial_rate_lines_pct')::numeric)
                                from den, jsonb_array_elements(den.metrics->'by_payer') x),
        'days_in_ar', (select metrics->'days_in_ar' from ar),
        'top_findings', (select titles from top3),
        'report_path', '/app/audits/' || run.id || '/report') end,
    'tier2', case when t2.id is null then null else jsonb_build_object('run_id', t2.id, 'status', t2.status,
        'accuracy_pct', t2.totals->'accuracy_pct', 'undercode_annual_usd', t2.totals->'undercode_annual_usd',
        'overcode_projected_usd', t2.totals->'overcode_projected_usd') end)
  from o left join owner on true left join run on true left join t2 on true
$$;
revoke all on function public.build_crm_payload(uuid) from public, anon, authenticated;
grant execute on function public.build_crm_payload(uuid) to service_role;

-- retry with backoff (PRD 14.1)
alter table crm_sync_log add column if not exists last_attempt_at timestamptz;

-- ---------- deletion requests + retention (PRD 13.3) -------------------------
alter table organizations add column if not exists phi_purged_at timestamptz;

create or replace function public.request_deletion() returns uuid
language plpgsql security definer set search_path = public as $$
declare v_org uuid := public.my_org_id(); v_id uuid;
begin
  if not public.is_org_owner(v_org) then raise exception 'Only the practice owner can request deletion'; end if;
  select id into v_id from deletion_requests where org_id = v_org and status in ('pending','approved');
  if v_id is not null then return v_id; end if;
  insert into deletion_requests (org_id, requested_by) values (v_org, auth.uid()) returning id into v_id;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), v_org, 'request_deletion', 'deletion_requests', v_id);
  return v_id;
end $$;

-- deletes PHI rows; returns storage paths for the Edge Function to remove (service role only)
create or replace function public.purge_org_phi(p_org uuid, p_reason text) returns text[]
language plpgsql security definer set search_path = public as $$
declare v_paths text[];
begin
  select coalesce(array_agg(storage_path), '{}') into v_paths from files where org_id = p_org;
  update findings set claim_line_id = null, sample_encounter_id = null where org_id = p_org;
  delete from chart_notes where org_id = p_org;
  delete from ai_reviews where org_id = p_org;
  delete from sample_encounters where org_id = p_org;
  delete from denials where org_id = p_org;
  delete from remits where org_id = p_org;
  delete from claim_lines where org_id = p_org;
  delete from claims where org_id = p_org;
  delete from cpt_frequency where org_id = p_org;
  delete from ar_snapshots where org_id = p_org;
  delete from staff_roster where org_id = p_org;
  delete from files where org_id = p_org;
  update organizations set phi_purged_at = now() where id = p_org;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (null, p_org, 'purge_phi:' || p_reason, 'organizations', p_org);
  return v_paths;
end $$;

-- orgs due for retention purge: non-clients, report delivered N days ago, not purged yet
create or replace function public.retention_due() returns setof uuid
language sql stable security definer set search_path = public as $$
  select o.id from organizations o
  where not coalesce(o.is_internal, false) and not coalesce(o.is_client, false) and o.phi_purged_at is null
    and exists (select 1 from files f where f.org_id = o.id)
    and (select max(r.published_at) from reports r where r.org_id = o.id)
        < now() - make_interval(days => get_setting('retention.prospect_days', 90)::int)
$$;

-- ---------- reference dataset versions (PRD 14.4, /admin/reference) ----------
create table if not exists ref_datasets (
  dataset text primary key,
  version text,
  row_count int,
  loaded_at timestamptz,
  status text default 'never' check (status in ('never','running','ok','failed')),
  error text,
  source text
);
alter table ref_datasets enable row level security;
drop policy if exists ref_datasets_read on ref_datasets;
create policy ref_datasets_read on ref_datasets for select to authenticated using (public.is_admin());
insert into ref_datasets (dataset, source, version, row_count, status, loaded_at)
select d, s, (select 'SAMPLE-TEST'), null, 'ok', now()
from (values ('leie','OIG LEIE downloadable file (monthly)'), ('ncci_ptp','CMS NCCI practitioner PTP (quarterly)'),
             ('ncci_mue','CMS NCCI practitioner MUE (quarterly)'), ('mpfs','CMS Physician Fee Schedule (annual)'),
             ('em_benchmarks','CMS Part B utilization by specialty (annual)'), ('carc_rarc','X12 CARC/RARC lists (quarterly)'),
             ('icd10','CMS ICD-10-CM code file (Oct + Apr)'), ('hcpcs','CMS HCPCS Level II (quarterly)'),
             ('lcd','CMS Medicare Coverage Database LCDs')) v(d, s)
on conflict (dataset) do nothing;
update ref_datasets set status = 'never', version = null, loaded_at = null where dataset in ('leie','hcpcs','lcd')
  and version = 'SAMPLE-TEST';
update ref_datasets set row_count = case dataset
    when 'ncci_ptp' then (select count(*) from ref_ncci_ptp) when 'ncci_mue' then (select count(*) from ref_ncci_mue)
    when 'mpfs' then (select count(*) from ref_mpfs) when 'em_benchmarks' then (select count(*) from ref_em_benchmarks)
    when 'carc_rarc' then (select count(*) from ref_carc_rarc) when 'icd10' then (select count(*) from ref_icd10) end
  where version = 'SAMPLE-TEST';

-- private bucket where admins drop CMS files for refresh-reference
insert into storage.buckets (id, name, public, file_size_limit)
values ('reference', 'reference', false, 52428800) on conflict (id) do nothing;
drop policy if exists reference_admin_insert on storage.objects;
create policy reference_admin_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'reference' and public.is_admin());

-- =====================================================================
-- ADMIN RPCs (every change is written to audit_log)
-- =====================================================================
create or replace function public.require_admin() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only (sign in with MFA)'; end if;
end $$;

create or replace function public.admin_dashboard() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_week timestamptz := date_trunc('week', now()); v jsonb;
begin
  if not public.internal_aal_ok() or public.current_app_role() not in ('admin','sales','coder') then
    raise exception 'Internal staff only';
  end if;
  select jsonb_build_object(
    'this_week', jsonb_build_object(
      'signups', (select count(*) from organizations where not coalesce(is_internal, false) and created_at >= v_week and public.is_member(id)),
      'uploads', (select count(*) from files where created_at >= v_week and parent_file_id is null and public.is_member(org_id)),
      'reports_delivered', (select count(*) from reports where published_at >= v_week and public.is_member(org_id)),
      'tier2_requests', (select count(*) from audit_runs where tier = 2 and created_at >= v_week and public.is_member(org_id))),
    'funnel', (select jsonb_build_object(
        'signed_up', count(*),
        'baa_signed', count(*) filter (where exists (select 1 from baa_agreements b where b.org_id = o.id)),
        'data_uploaded', count(*) filter (where exists (select 1 from files f where f.org_id = o.id) or o.phi_purged_at is not null),
        'report_delivered', count(*) filter (where exists (select 1 from reports r where r.org_id = o.id and r.published_at is not null)),
        'call_booked', count(*) filter (where o.call_booked_at is not null),
        'tier2', count(*) filter (where exists (select 1 from audit_runs r where r.org_id = o.id and r.tier = 2)))
      from organizations o where not coalesce(o.is_internal, false) and public.is_member(o.id)),
    'funnel_by_campaign', (select coalesce(jsonb_agg(t order by t.signed_up desc), '[]') from (
        select coalesce(o.utm->>'utm_campaign', '(none)') campaign, coalesce(o.utm->>'utm_source', '(direct)') source,
               count(*) signed_up,
               count(*) filter (where exists (select 1 from baa_agreements b where b.org_id = o.id)) baa_signed,
               count(*) filter (where exists (select 1 from files f where f.org_id = o.id)) data_uploaded,
               count(*) filter (where exists (select 1 from reports r where r.org_id = o.id and r.published_at is not null)) report_delivered,
               count(*) filter (where o.call_booked_at is not null) call_booked,
               count(*) filter (where exists (select 1 from audit_runs r where r.org_id = o.id and r.tier = 2)) tier2
        from organizations o where not coalesce(o.is_internal, false) and public.is_member(o.id) group by 1, 2) t),
    'failing_runs', (select coalesce(jsonb_agg(jsonb_build_object('run_id', r.id, 'org_id', r.org_id, 'org', o.name, 'tier', r.tier,
          'status', r.status, 'created_at', r.created_at,
          'failed_engines', (select jsonb_agg(engine) from engine_jobs j where j.run_id = r.id and j.status = 'failed'))), '[]')
        from audit_runs r join organizations o on o.id = r.org_id
        where public.is_member(r.org_id) and (r.status = 'failed'
          or (r.status in ('queued','running','scoring') and r.created_at < now() - interval '30 minutes' and r.tier = 1))),
    'alerts', public.admin_alerts(),
    'cost', (select jsonb_build_object(
        'tier2_runs', (select count(*) from audit_runs r where r.tier = 2 and public.is_member(r.org_id)),
        'ai_usd', round(coalesce(sum(a.input_tokens), 0) / 1e6 * get_setting('cost.token_price_input_per_mtok', 3)
                  + coalesce(sum(a.output_tokens), 0) / 1e6 * get_setting('cost.token_price_output_per_mtok', 15), 2),
        'coder_minutes', round(coalesce((select sum(extract(epoch from (e.qa_completed_at - e.qa_started_at)) / 60)
                          from sample_encounters e where e.qa_completed_at is not null and public.is_member(e.org_id)), 0)::numeric, 1),
        'coder_usd', round(coalesce((select sum(extract(epoch from (e.qa_completed_at - e.qa_started_at)) / 60)
                          from sample_encounters e where e.qa_completed_at is not null and public.is_member(e.org_id)), 0)::numeric
                          * get_setting('cost.coder_cost_per_minute', 0.75), 2))
        from ai_reviews a where public.is_member(a.org_id)))
  into v;
  v := v || jsonb_build_object('cost', (v->'cost') || jsonb_build_object('cost_per_tier2_audit',
          round(((v->'cost'->>'ai_usd')::numeric + (v->'cost'->>'coder_usd')::numeric) / nullif((v->'cost'->>'tier2_runs')::numeric, 0), 2)));
  return v;
end $$;

-- alerts (PRD 18.3); admin_alerts_for_job is used by the hourly job (service role)
create or replace function public.admin_alerts_for_job() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(a), '[]') from (
    select 'failed_run' as kind, format('%s audit run failed (%s)', o.name, r.id) as message, r.created_at as at
      from audit_runs r join organizations o on o.id = r.org_id where r.status = 'failed' and r.created_at > now() - interval '7 days'
    union all
    select 'reference_refresh', format('Reference refresh failed: %s', dataset), loaded_at from ref_datasets where status = 'failed'
    union all
    select 'crm_failures', format('%s CRM sync failures in the last hour', count(*)), max(at) from crm_sync_log
      where status = 'failed' and at > now() - interval '1 hour' having count(*) > 3
    union all
    select 'exclusion_review', format('%s exclusion match(es) waiting for review', count(*)), max(checked_at) from exclusion_checks
      where result in ('possible_match','confirmed_match') and review_decision is null having count(*) > 0
    union all
    select 'qa_backlog', format('%s encounter(s) in the QA queue for more than 2 business days', count(*)), min(r.created_at)
      from sample_encounters e join audit_runs r on r.id = e.run_id
      where e.review_status in ('ai_done','ai_failed') and r.status in ('running','qa_pending')
        and (select count(*) from generate_series(r.created_at::date + 1, current_date, interval '1 day') d
             where extract(isodow from d) < 6) > 2
      having count(*) > 0
    union all
    select 'deletion_request', format('Deletion request from %s', o.name), d.created_at
      from deletion_requests d join organizations o on o.id = d.org_id where d.status = 'pending'
  ) a
$$;

create or replace function public.admin_alerts() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.is_admin() then public.admin_alerts_for_job() else '[]'::jsonb end
$$;

create or replace function public.admin_emails() returns setof text
language sql stable security definer set search_path = public as $$
  select u.email::text from profiles p join auth.users u on u.id = p.id where p.role = 'admin'
$$;

create or replace function public.admin_org_list(p_search text default null, p_status text default null)
returns table (id uuid, name text, specialty text, lead_status text, is_client boolean, created_at timestamptz,
  provider_count int, headline_usd numeric, last_run_status text, coders text, sales_reps text, crm_lead_id text, utm_campaign text)
language sql stable security definer set search_path = public as $$
  select o.id, o.name, o.specialty, o.lead_status, coalesce(o.is_client, false), o.created_at, o.provider_count,
    (select (r.totals->>'headline_usd')::numeric from audit_runs r where r.org_id = o.id and r.tier = 1 and r.status = 'complete'
      order by r.finished_at desc nulls last limit 1),
    (select r.status::text from audit_runs r where r.org_id = o.id order by r.created_at desc limit 1),
    (select string_agg(p.full_name, ', ') from org_assignments a join profiles p on p.id = a.user_id where a.org_id = o.id and a.assignment = 'coder'),
    (select string_agg(p.full_name, ', ') from org_assignments a join profiles p on p.id = a.user_id where a.org_id = o.id and a.assignment = 'sales'),
    o.crm_lead_id, o.utm->>'utm_campaign'
  from organizations o
  where not coalesce(o.is_internal, false) and public.internal_aal_ok()
    and public.current_app_role() in ('admin','sales','coder') and public.is_member(o.id)
    and (p_search is null or o.name ilike '%' || p_search || '%')
    and (p_status is null or o.lead_status = p_status)
  order by o.created_at desc
$$;

create or replace function public.admin_org_detail(p_org uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v jsonb; v_phi boolean;
begin
  if public.current_app_role() not in ('admin','sales','coder') or not public.is_member(p_org) then raise exception 'Not allowed'; end if;
  v_phi := public.can_see_phi(p_org);
  select jsonb_build_object(
    'org', to_jsonb(o) - 'contact_consent_ip',
    'owner', (select jsonb_build_object('name', p.full_name, 'email', u.email, 'phone', p.phone) from profiles p
              join auth.users u on u.id = p.id where p.org_id = o.id and p.role = 'practice_owner' limit 1),
    'baa', (select coalesce(jsonb_agg(jsonb_build_object('version', b.baa_version, 'signer', b.signer_name, 'title', b.signer_title,
             'signed_at', b.signed_at, 'ip', host(b.signed_ip)) order by b.signed_at), '[]') from baa_agreements b where b.org_id = o.id),
    'providers', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.full_name, 'npi', p.npi,
             'specialty', p.specialty)), '[]') from providers p where p.org_id = o.id),
    'files', case when v_phi then (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'name', f.original_name,
             'type', f.detected_type, 'status', f.status, 'rows', f.row_count, 'created_at', f.created_at) order by f.created_at desc), '[]')
             from files f where f.org_id = o.id and f.parent_file_id is null) end,
    'runs', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'tier', r.tier, 'status', r.status, 'created_at', r.created_at,
             'finished_at', r.finished_at, 'headline_usd', r.totals->'headline_usd',
             'reports', (select coalesce(jsonb_agg(jsonb_build_object('id', rp.id, 'version', rp.version, 'published_at', rp.published_at,
                          'unpublished_at', rp.unpublished_at, 'hold_reason', rp.hold_reason, 'change_note', rp.change_note)
                          order by rp.version), '[]') from reports rp where rp.run_id = r.id),
             'engines', (select coalesce(jsonb_agg(jsonb_build_object('engine', j.engine, 'status', j.status, 'error', j.error,
                          'attempts', j.attempts) order by j.engine), '[]') from engine_jobs j where j.run_id = r.id))
             order by r.created_at desc), '[]') from audit_runs r where r.org_id = o.id),
    'assignments', (select coalesce(jsonb_agg(jsonb_build_object('user_id', a.user_id, 'name', p.full_name, 'assignment', a.assignment)), '[]')
             from org_assignments a join profiles p on p.id = a.user_id where a.org_id = o.id),
    'crm', (select coalesce(jsonb_agg(jsonb_build_object('event', c.event, 'status', c.status, 'at', c.at, 'note', c.note)
             order by c.at desc), '[]') from (select * from crm_sync_log where org_id = o.id order by at desc limit 20) c),
    'deletion_requests', (select coalesce(jsonb_agg(to_jsonb(d) order by d.created_at desc), '[]') from deletion_requests d where d.org_id = o.id),
    'connection_requests', (select coalesce(jsonb_agg(jsonb_build_object('option', s.option, 'pm_system', s.pm_system,
             'created_at', s.created_at)), '[]') from system_connection_requests s where s.org_id = o.id),
    'audit_log', case when public.is_admin() then (select coalesce(jsonb_agg(jsonb_build_object('at', l.at, 'action', l.action,
             'entity', l.entity, 'actor', p.full_name) order by l.at desc), '[]')
             from (select * from audit_log where org_id = o.id order by at desc limit 100) l left join profiles p on p.id = l.actor_id) end)
  into v from organizations o where o.id = p_org;
  return v;
end $$;

create or replace function public.admin_assign(p_org uuid, p_user uuid, p_assignment text, p_add boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  if p_add then
    if not exists (select 1 from profiles where id = p_user and role::text = case when p_assignment = 'coder' then 'coder' else 'sales' end
                   or (id = p_user and role = 'admin')) then
      raise exception 'User does not have the % role', p_assignment;
    end if;
    insert into org_assignments (user_id, org_id, assignment) values (p_user, p_org, p_assignment) on conflict do nothing;
  else
    delete from org_assignments where user_id = p_user and org_id = p_org and assignment = p_assignment;
  end if;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), p_org,
    case when p_add then 'assign_' else 'unassign_' end || p_assignment, 'profiles', p_user);
end $$;

create or replace function public.admin_set_client(p_org uuid, p_is_client boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  update organizations set is_client = p_is_client where id = p_org;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), p_org, 'set_client', 'organizations', p_org);
end $$;

create or replace function public.admin_set_setting(p_key text, p_value jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  update engine_settings set value = p_value, updated_by = auth.uid(), updated_at = now() where key = p_key;
  if not found then raise exception 'Unknown setting %', p_key; end if;
  insert into audit_log (actor_id, action, entity) values (auth.uid(), 'update_setting:' || p_key, 'engine_settings');
end $$;

create or replace function public.admin_save_fix_template(p_engine text, p_category text, p_text text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  if coalesce(trim(p_text), '') = '' then
    delete from fix_templates where engine = p_engine and category = coalesce(p_category, '*');
  else
    insert into fix_templates (engine, category, text, updated_at) values (p_engine, coalesce(p_category, '*'), trim(p_text), now())
    on conflict (engine, category) do update set text = excluded.text, updated_at = now();
  end if;
  insert into audit_log (actor_id, action, entity) values (auth.uid(), 'update_fix_template:' || p_engine || '/' || coalesce(p_category, '*'), 'fix_templates');
end $$;

create or replace function public.admin_save_specialty_rule(p_id uuid, p_active boolean, p_definition jsonb, p_severity text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  update specialty_rules set active = coalesce(p_active, active), definition = coalesce(p_definition, definition),
    severity = coalesce(p_severity::severity, severity) where id = p_id;
  insert into audit_log (actor_id, action, entity, entity_id) values (auth.uid(), 'update_specialty_rule', 'specialty_rules', p_id);
end $$;

-- a prompt edit always creates a new version (PRD 12.3)
create or replace function public.admin_create_prompt_version(p_task text, p_body text, p_model text, p_activate boolean)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_ver int;
begin
  perform public.require_admin();
  select coalesce(max(version), 0) + 1 into v_ver from prompt_versions where task = p_task;
  if p_activate then update prompt_versions set is_active = false where task = p_task; end if;
  insert into prompt_versions (task, version, body, model, is_active, created_by)
  values (p_task, v_ver, p_body, p_model, p_activate, auth.uid()) returning id into v_id;
  insert into audit_log (actor_id, action, entity, entity_id) values (auth.uid(), 'create_prompt_version', 'prompt_versions', v_id);
  return v_id;
end $$;

create or replace function public.admin_activate_prompt(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_task text;
begin
  perform public.require_admin();
  select task into v_task from prompt_versions where id = p_id;
  update prompt_versions set is_active = (id = p_id) where task = v_task;
  insert into audit_log (actor_id, action, entity, entity_id) values (auth.uid(), 'activate_prompt_version', 'prompt_versions', p_id);
end $$;

create or replace function public.admin_list_users() returns table (user_id uuid, full_name text, email text, role app_role,
  mfa_enrolled boolean, last_sign_in_at timestamptz, created_at timestamptz, assignments int)
language sql stable security definer set search_path = public as $$
  select p.id, p.full_name, u.email::text, p.role,
         exists (select 1 from auth.mfa_factors m where m.user_id = p.id and m.status = 'verified'),
         u.last_sign_in_at, p.created_at, (select count(*)::int from org_assignments a where a.user_id = p.id)
  from profiles p join auth.users u on u.id = p.id
  where public.is_admin() and p.org_id = '00000000-0000-0000-0000-000000000001'
  order by p.role, p.full_name
$$;

create or replace function public.admin_set_user_role(p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_admin();
  if p_role not in ('coder','sales','admin') then raise exception 'Internal roles only'; end if;
  if p_user = auth.uid() and p_role <> 'admin' then raise exception 'You cannot remove your own admin role'; end if;
  update profiles set role = p_role::app_role where id = p_user and org_id = '00000000-0000-0000-0000-000000000001';
  if not found then raise exception 'Internal user not found'; end if;
  insert into audit_log (actor_id, action, entity, entity_id) values (auth.uid(), 'set_role:' || p_role, 'profiles', p_user);
end $$;

create or replace function public.admin_audit_log(p_org uuid default null, p_actor uuid default null, p_action text default null,
  p_from date default null, p_to date default null, p_limit int default 200, p_offset int default 0)
returns table (id bigint, at timestamptz, actor text, org text, action text, entity text, entity_id uuid, ip text)
language sql stable security definer set search_path = public as $$
  select l.id, l.at, coalesce(p.full_name, case when l.actor_id is null then 'system' end), o.name, l.action, l.entity, l.entity_id, host(l.ip)
  from audit_log l left join profiles p on p.id = l.actor_id left join organizations o on o.id = l.org_id
  where public.is_admin()
    and (p_org is null or l.org_id = p_org) and (p_actor is null or l.actor_id = p_actor)
    and (p_action is null or l.action ilike '%' || p_action || '%')
    and (p_from is null or l.at >= p_from) and (p_to is null or l.at < p_to + 1)
  order by l.at desc limit least(coalesce(p_limit, 200), 5000) offset coalesce(p_offset, 0)
$$;

-- /admin/exclusions
create or replace function public.admin_exclusion_queue(p_all boolean default false) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'org', o.name, 'org_id', c.org_id, 'run_id', c.run_id,
    'subject_type', c.subject_type, 'subject_name', c.subject_name, 'subject_npi', c.subject_npi, 'source', c.source,
    'result', c.result, 'matched_record', c.matched_record, 'data_version', c.data_version, 'checked_at', c.checked_at,
    'review_decision', c.review_decision, 'review_note', c.review_note, 'reviewed_at', c.reviewed_at,
    'reviewer', (select full_name from profiles where id = c.reviewed_by)) order by c.checked_at), '[]')
  from exclusion_checks c join organizations o on o.id = c.org_id
  where public.is_admin() and c.result <> 'clear' and (p_all or c.review_decision is null)
$$;

create or replace function public.admin_review_exclusion(p_check uuid, p_decision text, p_note text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c record;
begin
  perform public.require_admin();
  if p_decision not in ('confirmed','cleared') then raise exception 'Decision must be confirmed or cleared'; end if;
  if coalesce(trim(p_note), '') = '' then raise exception 'Please record how you verified this (e.g. NPI / DOB checked)'; end if;
  update exclusion_checks set review_decision = p_decision, review_note = trim(p_note), reviewed_by = auth.uid(), reviewed_at = now(),
         result = case when p_decision = 'confirmed' then 'confirmed_match' else result end
  where id = p_check returning * into c;
  if c is null then raise exception 'Check not found'; end if;
  perform public.sync_exclusion_findings(c.run_id);
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), c.org_id, 'exclusion_' || p_decision, 'exclusion_checks', p_check);
  return jsonb_build_object('run_id', c.run_id, 'still_held', public.run_hold_reason(c.run_id) is not null);
end $$;

-- admin re-runs one engine (the run-audit function then re-scores and republishes)
create or replace function public.admin_rerun_engine(p_run uuid, p_engine text) returns void
language plpgsql security definer set search_path = public as $$
declare v_org uuid;
begin
  perform public.require_admin();
  select org_id into v_org from audit_runs where id = p_run;
  update engine_jobs set status = 'queued', error = null, attempts = 0 where run_id = p_run and engine = p_engine;
  if not found then raise exception 'Engine job not found'; end if;
  update audit_runs set status = 'queued' where id = p_run;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), v_org, 'rerun_engine:' || p_engine, 'audit_runs', p_run);
end $$;

create or replace function public.admin_unpublish_report(p_report uuid, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  perform public.require_admin();
  if coalesce(trim(p_note), '') = '' then raise exception 'A change note is required'; end if;
  update reports set unpublished_at = now(), change_note = trim(p_note) where id = p_report and unpublished_at is null returning * into r;
  if r is null then raise exception 'Report not found or already unpublished'; end if;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), r.org_id, 'unpublish_report', 'reports', p_report);
end $$;

-- correct a finding before republishing (PRD 18.2)
create or replace function public.admin_update_finding(p_finding uuid, p_title text, p_detail text, p_severity text,
  p_dollar numeric, p_hide boolean) returns void
language plpgsql security definer set search_path = public as $$
declare f record;
begin
  perform public.require_admin();
  update findings set title = coalesce(p_title, title), detail = coalesce(p_detail, detail),
    severity = coalesce(p_severity::severity, severity), dollar_impact = coalesce(p_dollar, dollar_impact),
    status = case when p_hide then 'qa_rejected' else status end
  where id = p_finding returning * into f;
  if f is null then raise exception 'Finding not found'; end if;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), f.org_id, 'update_finding', 'findings', p_finding);
end $$;

create or replace function public.admin_decide_deletion(p_request uuid, p_approve boolean) returns void
language plpgsql security definer set search_path = public as $$
declare d record;
begin
  perform public.require_admin();
  update deletion_requests set status = case when p_approve then 'approved' else 'rejected' end, approved_by = auth.uid()
  where id = p_request and status = 'pending' returning * into d;
  if d is null then raise exception 'Request not found or already decided'; end if;
  insert into audit_log (actor_id, org_id, action, entity, entity_id)
  values (auth.uid(), d.org_id, case when p_approve then 'approve_deletion' else 'reject_deletion' end, 'deletion_requests', p_request);
end $$;

-- ---------- permissions ------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array['my_context()','list_team()','remove_team_member(uuid,uuid)','request_deletion()',
    'admin_dashboard()','admin_alerts()','admin_org_list(text,text)','admin_org_detail(uuid)','admin_assign(uuid,uuid,text,boolean)',
    'admin_set_client(uuid,boolean)','admin_set_setting(text,jsonb)','admin_save_fix_template(text,text,text)',
    'admin_save_specialty_rule(uuid,boolean,jsonb,text)','admin_create_prompt_version(text,text,text,boolean)',
    'admin_activate_prompt(uuid)','admin_list_users()','admin_set_user_role(uuid,text)',
    'admin_audit_log(uuid,uuid,text,date,date,int,int)','admin_exclusion_queue(boolean)',
    'admin_review_exclusion(uuid,text,text)','admin_rerun_engine(uuid,text)','admin_unpublish_report(uuid,text)',
    'admin_update_finding(uuid,text,text,text,numeric,boolean)','admin_decide_deletion(uuid,boolean)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  foreach f in array array['internal_aal_ok()','owner_email(uuid)','queue_email(uuid,text,jsonb,text,text)',
    'purge_org_phi(uuid,text)','retention_due()','require_admin()','admin_alerts_for_job()','admin_emails()','org_for_owner_email(text)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
grant execute on function public.internal_aal_ok() to authenticated;
revoke all on function public.invitation_info(text) from public;
grant execute on function public.invitation_info(text) to anon, authenticated;
grant all on email_outbox, ref_datasets to service_role;
grant usage, select on sequence email_outbox_id_seq to service_role;

-- engine settings / prompts / specialty rules readable in the admin screens
drop policy if exists specialty_rules_read on specialty_rules;
create policy specialty_rules_read on specialty_rules for select to authenticated using (true);
