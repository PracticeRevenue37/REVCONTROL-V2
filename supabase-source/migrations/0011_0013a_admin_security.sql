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
create or replace function public.my_context() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('user_id', p.id, 'full_name', p.full_name, 'role', p.role, 'org_id', p.org_id,
    'org_name', o.name, 'is_internal', coalesce(o.is_internal, false),
    'mfa_required', p.role in ('coder','sales','admin')
                    and coalesce((select value #>> '{}' from engine_settings where key = 'security.require_mfa_internal'), 'true') = 'true',
    'aal', coalesce(auth.jwt()->>'aal', 'aal1'))
  from profiles p join organizations o on o.id = p.org_id where p.id = auth.uid()
$$;
create or replace function public.handle_new_signup()
returns trigger language plpgsql security definer set search_path = public as $$
declare meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb); new_org_id uuid; inv record;
begin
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
insert into organizations (id, name, is_internal, lead_status)
values ('00000000-0000-0000-0000-000000000002', 'Removed users (no access)', true, null) on conflict (id) do nothing;
create or replace function public.remove_team_member(p_user uuid, p_invitation uuid default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_org uuid := public.my_org_id();
begin
  if not public.is_org_owner(v_org) then raise exception 'Only the practice owner can manage the team'; end if;
  if p_invitation is not null then delete from invitations where id = p_invitation and org_id = v_org; return; end if;
  if p_user = auth.uid() then raise exception 'You cannot remove yourself'; end if;
  if not exists (select 1 from profiles where id = p_user and org_id = v_org) then raise exception 'Not a member of your practice'; end if;
  update profiles set role = 'practice_member', org_id = '00000000-0000-0000-0000-000000000002' where id = p_user;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), v_org, 'remove_member', 'profiles', p_user);
end $$;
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
alter table crm_sync_log add column if not exists last_attempt_at timestamptz;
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
create or replace function public.retention_due() returns setof uuid
language sql stable security definer set search_path = public as $$
  select o.id from organizations o
  where not coalesce(o.is_internal, false) and not coalesce(o.is_client, false) and o.phi_purged_at is null
    and exists (select 1 from files f where f.org_id = o.id)
    and (select max(r.published_at) from reports r where r.org_id = o.id)
        < now() - make_interval(days => get_setting('retention.prospect_days', 90)::int)
$$;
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
drop policy if exists reference_admin_insert on storage.objects;
create policy reference_admin_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'reference' and public.is_admin());
create or replace function public.require_admin() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only (sign in with MFA)'; end if;
end $$;