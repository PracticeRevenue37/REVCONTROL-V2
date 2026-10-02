-- =====================================================================
-- Migration 0010: onboarding wizard, upload center, column mapping,
-- workflow questionnaire                (PRD 4 Journey A, 7, 7.4, 7.5, 12.2, App. A)
-- Safe to re-run.
-- =====================================================================

-- ---------- internal organization (home of coder / sales / admin users) ----
insert into organizations (id, name, is_internal, lead_status)
values ('00000000-0000-0000-0000-000000000001', 'Internal team', true, null)
on conflict (id) do nothing;

-- Run once from the SQL editor to make an existing user the first admin:
--   select public.bootstrap_admin('you@company.com');
create or replace function public.bootstrap_admin(p_email text) returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid;
begin
  select id into v_uid from auth.users where lower(email) = lower(p_email);
  if v_uid is null then raise exception 'No user with email %', p_email; end if;
  insert into profiles (id, org_id, full_name, role)
  values (v_uid, '00000000-0000-0000-0000-000000000001', p_email, 'admin')
  on conflict (id) do update set org_id = excluded.org_id, role = 'admin';
end $$;
revoke all on function public.bootstrap_admin(text) from public, anon, authenticated;

-- ---------- new columns ----------------------------------------------
alter table organizations add column if not exists is_client boolean default false;
alter table organizations add column if not exists call_booked_at timestamptz;
alter table organizations add column if not exists tier2_requested_at timestamptz;
alter table payers add column if not exists confirmed boolean default false;
alter table files add column if not exists parent_file_id uuid references files(id) on delete cascade;
alter table files add column if not exists size_bytes bigint;
-- which upload created each row (so a wrong file can be removed cleanly)
alter table denials add column if not exists source_file_id uuid references files(id) on delete set null;
alter table ar_snapshots add column if not exists source_file_id uuid references files(id) on delete set null;
alter table fee_schedules add column if not exists source_file_id uuid references files(id) on delete set null;
alter table staff_roster add column if not exists source_file_id uuid references files(id) on delete set null;

-- ---------- staff roster (exclusion screening for non-provider staff) --
drop policy if exists staff_roster_owner_write on staff_roster;
create policy staff_roster_owner_write on staff_roster for all to authenticated
  using (public.is_org_owner(org_id)) with check (public.is_org_owner(org_id));

-- ---------- CPT frequency by provider (E/M quick screen input, PRD 7) --
create table if not exists cpt_frequency (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  source_file_id uuid references files(id) on delete cascade,
  provider_id uuid references providers(id),
  provider_name text,
  cpt text not null,
  line_count int not null,
  period_start date,
  period_end date
);
alter table cpt_frequency enable row level security;
drop policy if exists cpt_frequency_read on cpt_frequency;
create policy cpt_frequency_read on cpt_frequency for select to authenticated using (public.is_member(org_id));
create index if not exists cpt_frequency_org on cpt_frequency (org_id);

-- ---------- "Connect my system" interest (PRD 7.5) --------------------
create table if not exists system_connection_requests (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  pm_system text,
  option text not null check (option in ('guided_session','clearinghouse_era','sftp','pm_api')),
  notes text,
  requested_by uuid references profiles(id),
  created_at timestamptz default now()
);
alter table system_connection_requests enable row level security;
drop policy if exists system_connection_requests_read on system_connection_requests;
create policy system_connection_requests_read on system_connection_requests for select to authenticated
  using (public.is_member(org_id));

create or replace function public.request_system_connection(p_option text, p_notes text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_org uuid := public.my_org_id(); v_id uuid;
begin
  if v_org is null or not public.is_practice_user(v_org) then raise exception 'Only practice users can do this'; end if;
  insert into system_connection_requests (org_id, pm_system, option, notes, requested_by)
  select v_org, pm_system, p_option, nullif(trim(p_notes), ''), auth.uid() from organizations where id = v_org
  returning id into v_id;
  return v_id;
end $$;

-- ---------- file registration (all supported report types) ------------
drop function if exists public.register_file(text, text, text);
create or replace function public.register_file(
  p_storage_path text,
  p_original_name text,
  p_report_type text default null,
  p_size_bytes bigint default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_org uuid := public.my_org_id(); v_id uuid; v_first boolean;
begin
  if v_org is null or not public.is_practice_user(v_org) then
    raise exception 'Only practice users can upload files';
  end if;
  if not public.has_signed_baa() then
    raise exception 'Please sign the BAA before uploading any files';
  end if;
  if split_part(p_storage_path, '/', 1) <> v_org::text then
    raise exception 'Invalid storage path';
  end if;
  if p_size_bytes is not null and p_size_bytes > 200 * 1024 * 1024 then
    raise exception 'Files over 200 MB are not accepted';
  end if;
  if p_report_type is not null and p_report_type not in
     ('auto','payment_detail','charge_detail','ar_aging','denial_report','fee_schedule','staff_roster',
      'cpt_frequency','835','837P','unknown') then
    raise exception 'Unknown report type: %', p_report_type;
  end if;

  select not exists (select 1 from files where org_id = v_org) into v_first;

  insert into files (org_id, uploaded_by, storage_path, original_name, detected_type, status, size_bytes)
  values (v_org, auth.uid(), p_storage_path, p_original_name,
          case when p_report_type in ('auto', 'unknown') then null else p_report_type end, 'uploaded', p_size_bytes)
  returning id into v_id;

  if v_first then
    update organizations set lead_status = 'data_uploaded'
    where id = v_org and lead_status in ('signed_up', 'baa_signed');
  end if;

  insert into audit_log (actor_id, org_id, action, entity, entity_id)
  values (auth.uid(), v_org, 'upload_file', 'files', v_id);
  return v_id;
end $$;

-- practice user deletes a file they uploaded by mistake (rows it created go with it)
create or replace function public.delete_file(p_file_id uuid) returns text
language plpgsql security definer set search_path = public as $$
declare f record;
begin
  select * into f from files where id = p_file_id;
  if f is null or not public.is_practice_user(f.org_id) then raise exception 'File not found'; end if;
  create temp table if not exists _del_lines (id uuid) on commit drop;
  truncate _del_lines;
  insert into _del_lines select cl.id from claim_lines cl join claims c on c.id = cl.claim_id
   where c.source_file_id = p_file_id
     and not exists (select 1 from sample_encounters s where s.claim_id = c.id);
  -- payment-type file: undo what it wrote onto the claim lines
  if f.detected_type in ('payment_detail', '835') then
    delete from denials where claim_line_id in (select r.claim_line_id from remits r where r.source_file_id = p_file_id);
    update claim_lines set allowed = null, paid = null, carc = null, rarc = null
     where id in (select r.claim_line_id from remits r where r.source_file_id = p_file_id);
  end if;
  delete from denials where claim_line_id in (select id from _del_lines) or source_file_id = p_file_id;
  delete from ar_snapshots where source_file_id = p_file_id;
  delete from fee_schedules where source_file_id = p_file_id;
  delete from staff_roster where source_file_id = p_file_id;
  delete from remits where source_file_id = p_file_id or claim_line_id in (select id from _del_lines);
  update findings set claim_line_id = null where claim_line_id in (select id from _del_lines);
  delete from claims where source_file_id = p_file_id and not exists
    (select 1 from sample_encounters s where s.claim_id = claims.id);
  delete from cpt_frequency where source_file_id = p_file_id;
  delete from files where id = p_file_id or parent_file_id = p_file_id;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), f.org_id, 'delete_file', 'files', p_file_id);
  return f.storage_path;
end $$;

-- ---------- column mapping (PRD 7 step 4, 12.2 /app/upload/:fileId/map) --
-- p_mapping = {"their column header": "our_field"}; saved per org + PM system + header layout
create or replace function public.save_column_mapping(p_file_id uuid, p_mapping jsonb, p_report_type text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare f record; v_sig text; v_id uuid; v_type text;
begin
  select * into f from files where id = p_file_id;
  if f is null or not public.is_practice_user(f.org_id) then raise exception 'File not found'; end if;
  v_type := coalesce(p_report_type, f.detected_type);
  if v_type is null then raise exception 'Choose the report type first'; end if;
  v_sig := f.error->>'header_signature';
  if v_sig is null then raise exception 'This file has no header layout to map'; end if;
  if jsonb_typeof(p_mapping) <> 'object' then raise exception 'Mapping must be an object'; end if;

  delete from column_mappings where org_id = f.org_id and report_type = v_type and header_signature = v_sig;
  insert into column_mappings (org_id, pm_system, report_type, header_signature, mapping)
  select f.org_id, o.pm_system, v_type, v_sig, p_mapping from organizations o where o.id = f.org_id
  returning id into v_id;
  update files set detected_type = v_type, status = 'uploaded' where id = p_file_id;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), f.org_id, 'save_mapping', 'files', p_file_id);
  return v_id;
end $$;

-- ---------- workflow questionnaire (Appendix A) -------------------------
create table if not exists questionnaire_questions (
  id text primary key,
  position int not null,
  question text not null,
  options jsonb not null,          -- [{"value": "...", "label": "...", "points": n}]
  feeds text                       -- 'workflow' | 'credentialing' | 'coding' | 'compliance'
);
alter table questionnaire_questions enable row level security;
drop policy if exists questionnaire_questions_read on questionnaire_questions;
create policy questionnaire_questions_read on questionnaire_questions for select to authenticated using (true);

insert into questionnaire_questions (id, position, question, options, feeds) values
 ('q1_elig_method', 1, 'How do you verify insurance eligibility?',
  '[{"value":"realtime","label":"Real-time electronic check","points":0},{"value":"portal","label":"Payer portal manually","points":5},{"value":"phone","label":"Phone","points":10},{"value":"none","label":"We don''t routinely verify","points":15}]', 'workflow'),
 ('q2_elig_timing', 2, 'When is eligibility verified?',
  '[{"value":"every_visit","label":"Before every visit","points":0},{"value":"first_visit","label":"At first visit only","points":10},{"value":"on_problem","label":"Only when there''s a problem","points":15}]', 'workflow'),
 ('q3_auth_tracking', 3, 'How are prior authorizations tracked?',
  '[{"value":"log","label":"Tracking tool or log with expiry dates","points":0},{"value":"chart_notes","label":"Notes in the chart","points":5},{"value":"none","label":"Not tracked","points":15}]', 'workflow'),
 ('q4_auth_owner', 4, 'Who owns prior authorizations?',
  '[{"value":"dedicated","label":"Dedicated staff","points":0},{"value":"front_desk","label":"Shared by front desk","points":5},{"value":"no_one","label":"No one specific","points":10}]', 'workflow'),
 ('q5_cred_tracking', 5, 'How do you track provider credentialing and re-credentialing dates?',
  '[{"value":"system","label":"Tracking system","points":0},{"value":"spreadsheet","label":"Spreadsheet","points":5},{"value":"none","label":"Not tracked","points":10}]', 'credentialing'),
 ('q6_new_provider', 6, 'Do new providers see patients before payer enrollment is complete?',
  '[{"value":"never","label":"Never","points":0},{"value":"sometimes","label":"Sometimes","points":5},{"value":"often","label":"Often","points":10}]', 'credentialing'),
 ('q7_coding_by', 7, 'Who assigns codes?',
  '[{"value":"coder","label":"Certified coder","points":0},{"value":"provider_reviewed","label":"Provider with coder review","points":3},{"value":"provider_only","label":"Provider only","points":8}]', 'coding'),
 ('q8_last_audit', 8, 'When was your last coding audit?',
  '[{"value":"12_months","label":"Within 12 months","points":0},{"value":"1_3_years","label":"1-3 years","points":3},{"value":"never","label":"Never","points":7}]', 'coding'),
 ('q9_denial_workflow', 9, 'How are denials worked?',
  '[{"value":"7_days","label":"Worked within 7 days with root-cause tracking","points":0},{"value":"when_time","label":"Worked when time allows","points":5},{"value":"not_regular","label":"Not regularly worked","points":5}]', 'workflow'),
 ('q10_exclusion_checks', 10, 'How often do you screen staff against exclusion lists?',
  '[{"value":"monthly","label":"Monthly","points":0},{"value":"at_hire","label":"At hire only","points":3},{"value":"never","label":"Never","points":5}]', 'compliance')
on conflict (id) do update set position = excluded.position, question = excluded.question,
  options = excluded.options, feeds = excluded.feeds;

create or replace function public.submit_questionnaire(p_answers jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare v_org uuid := public.my_org_id(); q record; v_missing text[];
begin
  if v_org is null or not public.is_practice_user(v_org) then raise exception 'Only practice users can answer'; end if;
  for q in select * from questionnaire_questions order by position loop
    if not exists (select 1 from jsonb_array_elements(q.options) o where o->>'value' = p_answers->>q.id) then
      v_missing := array_append(v_missing, q.position::text);
    end if;
  end loop;
  if v_missing is not null then raise exception 'Please answer question(s) %', array_to_string(v_missing, ', '); end if;
  insert into questionnaire_responses (org_id, answers, submitted_by, submitted_at)
  values (v_org, p_answers, auth.uid(), now())
  on conflict (org_id) do update set answers = excluded.answers, submitted_by = excluded.submitted_by, submitted_at = now();
  return public.workflow_score(v_org);
end $$;

-- 0-100 risk score from the answers (higher = riskier)
create or replace function public.workflow_score(p_org uuid) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(sum((o->>'points')::int), 0)::int
  from questionnaire_responses r
  cross join questionnaire_questions q
  cross join lateral jsonb_array_elements(q.options) o
  where r.org_id = p_org and o->>'value' = r.answers->>q.id
$$;

-- ---------- upload checklist with ticks (PRD 7.4) ------------------------
create or replace function public.upload_checklist() returns jsonb
language sql stable security definer set search_path = public as $$
  with o as (select public.my_org_id() as id),
  parsed as (select detected_type, count(*) n from files f, o where f.org_id = o.id and f.status = 'parsed' group by 1)
  select jsonb_build_array(
    jsonb_build_object('key','remittance','label','835 remittance files (ERAs) or payment detail report',
      'period','Last 12 months (minimum 6)','unlocks','Denials, underpayments, collections','required',true,
      'types', jsonb_build_array('835','payment_detail'),
      'done', exists (select 1 from parsed where detected_type in ('835','payment_detail'))),
    jsonb_build_object('key','claims','label','837P claim files or charge detail report with CPT, modifiers, ICD-10, provider, DOS',
      'period','Same period','unlocks','NCCI, modifiers, E/M distribution, ICD-10 screen','required',true,
      'types', jsonb_build_array('837P','charge_detail'),
      'done', exists (select 1 from parsed where detected_type in ('837P','charge_detail'))),
    jsonb_build_object('key','ar_aging','label','A/R aging by payer','period','Current','unlocks','Days in A/R, A/R over 90',
      'required',true,'types', jsonb_build_array('ar_aging'),
      'done', exists (select 1 from parsed where detected_type = 'ar_aging')),
    jsonb_build_object('key','denial_report','label','Denial report','period','Same period',
      'unlocks','Denials when 835s are incomplete','required',false,'types', jsonb_build_array('denial_report'),
      'done', exists (select 1 from parsed where detected_type = 'denial_report')),
    jsonb_build_object('key','fee_schedule','label','Payer fee schedules','period','Current contracts',
      'unlocks','Commercial underpayments','required',false,'types', jsonb_build_array('fee_schedule'),
      'done', exists (select 1 from parsed where detected_type = 'fee_schedule')),
    jsonb_build_object('key','staff_roster','label','Staff roster','period','Current',
      'unlocks','Exclusion screening for non-provider staff','required',false,'types', jsonb_build_array('staff_roster'),
      'done', exists (select 1 from parsed where detected_type = 'staff_roster')
              or exists (select 1 from staff_roster s, o where s.org_id = o.id)))
$$;

-- ---------- onboarding progress (resumable wizard, PRD 12.2) --------------
-- steps: practice profile -> locations -> providers -> BAA -> upload -> questionnaire -> run
create or replace function public.onboarding_status() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'profile',       coalesce((select group_npi is not null and tax_id_last4 is not null
                                 from organizations where id = public.my_org_id()), false),
    'locations',     exists (select 1 from locations where org_id = public.my_org_id()),
    'providers',     exists (select 1 from providers where org_id = public.my_org_id()),
    'payers',        exists (select 1 from payers    where org_id = public.my_org_id()),
    'baa',           public.has_signed_baa(),
    'upload',        not exists (select 1 from jsonb_array_elements(public.upload_checklist()) i
                                 where (i->>'required')::boolean and not (i->>'done')::boolean),
    'questionnaire', exists (select 1 from questionnaire_responses where org_id = public.my_org_id()),
    'run',           exists (select 1 from audit_runs where org_id = public.my_org_id())
  )
$$;

-- ---------- export instructions (PRD 7.4 help_articles) -------------------
insert into help_articles (pm_system, report_type, markdown) values
 ('generic','payment_detail', E'**Payment detail / 835 remittance (last 12 months)**\n\n1. In your PM system open **Reports** and find the payment, remittance or ERA report.\n2. Choose the last 12 months (at least 6).\n3. Include claim number, line number, CPT, payer, billed, allowed, paid, adjustment group and reason codes (CARC), remark codes (RARC) and check date.\n4. Export as **CSV or Excel**. If your clearinghouse gives 835 files, upload them directly (a .zip of many files is fine).'),
 ('generic','charge_detail', E'**Charge detail / 837P claims (same period)**\n\n1. Open the charge or transaction detail report.\n2. Include one row per service line: claim number, line number, patient account, date of service, rendering provider NPI, payer, place of service, CPT, modifiers, units, diagnosis codes, charge and claim created date.\n3. Export as **CSV or Excel**, or upload 837P files from your clearinghouse.'),
 ('generic','ar_aging', E'**A/R aging by payer (current)**\n\n1. Run the A/R aging report grouped by payer.\n2. Buckets: 0-30, 31-60, 61-90, 91-120, 120+.\n3. Export as **CSV or Excel**.'),
 ('generic','denial_report', E'**Denial report (optional)**\n\nExport denied lines with claim number, line, CPT, payer, denial reason code, amount and denial date.'),
 ('generic','fee_schedule', E'**Payer fee schedules (optional)**\n\nOne row per payer + CPT (+ modifier) with the contracted rate. This lets us check commercial underpayments.'),
 ('generic','staff_roster', E'**Staff roster (optional)**\n\nFirst name, last name, role and NPI (if any) for every staff member. Used only for exclusion screening. You can also type names in Settings.')
on conflict (pm_system, report_type) do nothing;

-- ---------- permissions ------------------------------------------------------
revoke all on function public.request_system_connection(text, text) from public, anon;
revoke all on function public.register_file(text, text, text, bigint) from public, anon;
revoke all on function public.delete_file(uuid) from public, anon;
revoke all on function public.save_column_mapping(uuid, jsonb, text) from public, anon;
revoke all on function public.submit_questionnaire(jsonb) from public, anon;
revoke all on function public.workflow_score(uuid) from public, anon, authenticated;
revoke all on function public.upload_checklist() from public, anon;
revoke all on function public.onboarding_status() from public, anon;
grant execute on function public.request_system_connection(text, text) to authenticated;
grant execute on function public.register_file(text, text, text, bigint) to authenticated;
grant execute on function public.delete_file(uuid) to authenticated;
grant execute on function public.save_column_mapping(uuid, jsonb, text) to authenticated;
grant execute on function public.submit_questionnaire(jsonb) to authenticated;
grant execute on function public.upload_checklist() to authenticated;
grant execute on function public.onboarding_status() to authenticated;
grant all on cpt_frequency, system_connection_requests, questionnaire_questions to service_role;
