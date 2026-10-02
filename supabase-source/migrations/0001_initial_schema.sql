-- =====================================================================
-- AI Billing & Revenue Cycle Audit Platform
-- Migration 0001: full schema + RLS  (PRD sections 6, 13.2)
-- Run in: Supabase Dashboard -> SQL Editor -> New query -> Run
--
-- Fixes vs PRD (gaps found during review):
--  * Added tables the PRD mentions but never defines: help_articles,
--    specialty_rules, ref_lcd_codes
--  * Added missing columns: organizations (timezone, tax_id_last4, consent,
--    lead_status), audit_runs (sample_seed, baseline_run_id),
--    findings (sample_encounter_id, priority_score, fix_recommendation),
--    claims (patient_name_enc)
--  * Added org_id to ai_reviews, qa_reviews, provider_scores, reports,
--    engine_jobs so RLS stays simple
--  * run_status gets 'awaiting_notes' for Tier 2
--  * profiles.role defaults to least-privileged 'practice_member'
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- ENUMS ----------------------------------------------------
create type app_role as enum ('practice_owner','practice_member','coder','sales','admin');
create type run_status as enum ('draft','queued','running','scoring','awaiting_notes','qa_pending','complete','failed');
create type finding_direction as enum ('overcode','undercode','lost_revenue','compliance','info');
create type severity as enum ('low','medium','high','critical');

-- ---------- ORG STRUCTURE & ACCESS -----------------------------------
create table organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  specialty text,
  group_npi text,
  tax_id_last4 text,
  pm_system text,
  provider_count int,
  is_internal boolean default false,
  timezone text default 'America/New_York',
  utm jsonb,
  crm_lead_id text,
  lead_status text default 'signed_up',
  terms_accepted_at timestamptz,
  contact_consent boolean default false,
  contact_consent_text text,
  contact_consent_at timestamptz,
  contact_consent_ip inet,
  created_at timestamptz default now()
);

create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  org_id uuid not null references organizations(id),
  full_name text,
  phone text,
  role app_role not null default 'practice_member',
  created_at timestamptz default now()
);

create table org_assignments (
  user_id uuid references profiles(id) on delete cascade,
  org_id uuid references organizations(id) on delete cascade,
  assignment text not null check (assignment in ('coder','sales')),
  primary key (user_id, org_id, assignment)
);

create table invitations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  email text not null,
  role app_role not null check (role in ('practice_owner','practice_member')),
  invited_by uuid references profiles(id),
  token_hash text not null,
  expires_at timestamptz not null,
  accepted_at timestamptz
);

create table locations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  name text,
  address1 text, city text, state text, zip text,
  location_npi text,
  pos_default text,
  mpfs_locality text
);

create table providers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  full_name text not null,
  npi text,
  specialty text,
  credential text,
  active boolean default true
);

create table provider_locations (
  provider_id uuid references providers(id) on delete cascade,
  location_id uuid references locations(id) on delete cascade,
  primary key (provider_id, location_id)
);

create table staff_roster (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  first_name text not null,
  last_name text not null,
  role text,
  npi text,
  dob_enc bytea
);

create table baa_agreements (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  baa_version text not null,
  signer_id uuid not null references profiles(id),
  signer_name text not null,
  signer_title text,
  signed_ip inet,
  signed_at timestamptz default now(),
  pdf_path text
);

-- ---------- INGESTION ------------------------------------------------
create table files (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  uploaded_by uuid references profiles(id),
  storage_path text not null,
  original_name text,
  detected_type text,  -- '835','837P','ar_aging','denial_report','charge_detail','cpt_frequency','fee_schedule','chart_note','unknown'
  status text default 'uploaded'
    check (status in ('uploaded','parsing','needs_mapping','parsed','failed')),
  row_count int,
  error jsonb,
  created_at timestamptz default now()
);

create table column_mappings (
  id uuid primary key default gen_random_uuid(),
  org_id uuid references organizations(id),   -- null = global template
  pm_system text,
  report_type text not null,
  header_signature text not null,
  mapping jsonb not null,                      -- {"their column": "our_field"}
  created_at timestamptz default now()
);

create table payers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  name text not null,
  payer_type text check (payer_type in
    ('medicare','medicare_advantage','medicaid','medicaid_mco','commercial','workers_comp','self_pay','other')),
  payer_id_edi text
);

create table claims (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  source_file_id uuid references files(id),
  claim_number text,
  patient_account_enc bytea,   -- encrypted with pgcrypto
  patient_name_enc bytea,      -- encrypted with pgcrypto
  patient_hash text,           -- salted hash for matching without decrypting
  provider_id uuid references providers(id),
  payer_id uuid references payers(id),
  dos date not null,
  pos text,
  total_charge numeric(12,2),
  total_paid numeric(12,2),
  status text
);

create table claim_lines (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid references claims(id) on delete cascade,
  org_id uuid not null references organizations(id),
  line_no int,
  cpt text not null,
  modifiers text[] default '{}',
  units numeric(8,2) default 1,
  icd10 text[] default '{}',
  charge numeric(12,2),
  allowed numeric(12,2),
  paid numeric(12,2),
  carc text[],
  rarc text[]
);

create table remits (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  claim_line_id uuid references claim_lines(id),
  source_file_id uuid references files(id),
  payer_id uuid references payers(id),
  claim_status_code text,
  billed numeric(12,2), allowed numeric(12,2), paid numeric(12,2),
  patient_resp numeric(12,2),
  adjustments jsonb,           -- [{group:'CO', carc:'97', amount: 45.00}]
  rarc text[],
  check_date date,
  check_number text
);

create table denials (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  claim_line_id uuid references claim_lines(id),
  payer_id uuid references payers(id),
  group_code text, carc text, rarc text[],
  category text,
  denied_amount numeric(12,2),
  denial_date date,
  appeal_deadline date
);

create table ar_snapshots (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  as_of date not null,
  payer_id uuid references payers(id),
  bucket text check (bucket in ('0-30','31-60','61-90','91-120','120+')),
  balance numeric(14,2) not null
);

create table fee_schedules (
  id uuid primary key default gen_random_uuid(),
  org_id uuid references organizations(id),   -- null = Medicare PFS
  payer_id uuid references payers(id),
  cpt text not null,
  modifier text,
  facility boolean default false,
  rate numeric(12,2) not null,
  effective_from date, effective_to date
);

create table questionnaire_responses (
  org_id uuid primary key references organizations(id),
  answers jsonb not null,
  submitted_by uuid references profiles(id),
  submitted_at timestamptz default now()
);

create table help_articles (
  id uuid primary key default gen_random_uuid(),
  pm_system text not null,
  report_type text not null,
  markdown text not null,
  updated_at timestamptz default now(),
  unique (pm_system, report_type)
);

-- ---------- AI PROMPTS -----------------------------------------------
create table prompt_versions (
  id uuid primary key default gen_random_uuid(),
  task text not null,          -- 'chart_review','narrative'
  version int not null,
  body text not null,
  model text not null,
  is_active boolean default false,
  created_by uuid references profiles(id),
  created_at timestamptz default now(),
  unique (task, version)
);

-- ---------- RUNS & RESULTS -------------------------------------------
create table audit_runs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  tier smallint not null check (tier in (1,2)),
  status run_status default 'draft',
  period_start date,
  period_end date,
  sample_seed bigint,
  sample_size_per_provider int,
  baseline_run_id uuid references audit_runs(id),
  totals jsonb,                -- {undercode_usd, overcode_risk_usd, denial_recoverable_usd, underpayment_usd, ...}
  created_at timestamptz default now(),
  started_at timestamptz,
  finished_at timestamptz
);

create table engine_jobs (
  id uuid primary key default gen_random_uuid(),
  run_id uuid references audit_runs(id) on delete cascade,
  org_id uuid not null references organizations(id),
  engine text not null,
  status text default 'queued' check (status in ('queued','running','done','failed','skipped')),
  ref_versions jsonb,
  attempts int default 0,
  error text,
  started_at timestamptz, finished_at timestamptz
);

create table engine_settings (
  key text primary key,        -- e.g. 'denials.high_rate_threshold'
  value jsonb not null,
  description text,
  updated_by uuid references profiles(id),
  updated_at timestamptz default now()
);

create table specialty_rules (
  id uuid primary key default gen_random_uuid(),
  specialty text not null,
  rule_key text not null,
  definition jsonb not null,
  severity severity not null,
  active boolean default true,
  version text not null default '1',
  unique (specialty, rule_key, version)
);

create table sample_encounters (
  id uuid primary key default gen_random_uuid(),
  run_id uuid references audit_runs(id) on delete cascade,
  org_id uuid not null references organizations(id),
  claim_id uuid references claims(id),
  provider_id uuid references providers(id),
  stratum text,
  note_status text default 'awaiting' check (note_status in ('awaiting','uploaded','unavailable')),
  review_status text default 'pending' check (review_status in ('pending','ai_done','ai_failed','qa_complete'))
);

create table findings (
  id uuid primary key default gen_random_uuid(),
  run_id uuid references audit_runs(id) on delete cascade,
  org_id uuid not null references organizations(id),
  engine text not null,        -- 'denials','ar','ncci','underpayment','em_distribution','modifiers','exclusion','enrollment','workflow','icd10','hygiene','specialty','chart_review'
  category text not null,
  title text not null,
  detail text,
  provider_id uuid references providers(id),
  claim_line_id uuid references claim_lines(id),
  sample_encounter_id uuid references sample_encounters(id),
  direction finding_direction not null,
  severity severity not null,
  dollar_impact numeric(12,2) default 0,
  priority_score int,
  fix_recommendation text,
  evidence jsonb,
  status text default 'open' check (status in ('open','qa_accepted','qa_edited','qa_rejected')),
  created_at timestamptz default now()
);

create table chart_notes (
  id uuid primary key default gen_random_uuid(),
  sample_encounter_id uuid references sample_encounters(id) on delete cascade,
  org_id uuid not null references organizations(id),
  file_id uuid references files(id),
  text_enc bytea,              -- full text, encrypted
  deidentified_enc bytea,      -- text sent to AI, encrypted
  ocr_used boolean default false
);

create table ai_reviews (
  id uuid primary key default gen_random_uuid(),
  sample_encounter_id uuid references sample_encounters(id) on delete cascade,
  org_id uuid not null references organizations(id),
  prompt_version_id uuid references prompt_versions(id),
  model text not null,
  result jsonb,
  valid boolean,
  input_tokens int, output_tokens int, latency_ms int,
  created_at timestamptz default now()
);

create table qa_reviews (
  id uuid primary key default gen_random_uuid(),
  finding_id uuid references findings(id) on delete cascade,
  org_id uuid not null references organizations(id),
  coder_id uuid not null references profiles(id),
  decision text not null check (decision in ('accept','edit','reject')),
  edited_values jsonb,
  reason text,
  is_second_review boolean default false,
  decided_at timestamptz default now()
);

create table provider_scores (
  run_id uuid references audit_runs(id) on delete cascade,
  provider_id uuid references providers(id),
  org_id uuid not null references organizations(id),
  lines_reviewed int, accuracy_pct numeric(5,2),
  overcode_pct numeric(5,2), undercode_pct numeric(5,2),
  undercode_usd numeric(12,2), overcode_risk_usd numeric(12,2),
  band text,
  primary key (run_id, provider_id)
);

create table reports (
  id uuid primary key default gen_random_uuid(),
  run_id uuid references audit_runs(id) on delete cascade,
  org_id uuid not null references organizations(id),
  version int not null default 1,
  payload jsonb not null,
  pdf_path text,
  published_at timestamptz,
  unpublished_at timestamptz,
  change_note text
);

create table exclusion_checks (
  id uuid primary key default gen_random_uuid(),
  run_id uuid references audit_runs(id),
  org_id uuid not null references organizations(id),
  subject_type text check (subject_type in ('provider','staff')),
  subject_id uuid,
  source text check (source in ('LEIE','SAM')),
  result text check (result in ('clear','possible_match','confirmed_match')),
  matched_record jsonb,
  data_version text,
  reviewed_by uuid references profiles(id),
  checked_at timestamptz default now()
);

-- ---------- GOVERNANCE -----------------------------------------------
create table crm_sync_log (
  id bigserial primary key,
  org_id uuid references organizations(id),
  event text not null,
  request_summary jsonb,
  response_code int,
  status text,
  attempts int default 1,
  at timestamptz default now()
);

create table deletion_requests (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  requested_by uuid references profiles(id),
  status text default 'pending' check (status in ('pending','approved','completed','rejected')),
  approved_by uuid references profiles(id),
  completed_at timestamptz,
  created_at timestamptz default now()
);

create table audit_log (
  id bigserial primary key,
  actor_id uuid,
  org_id uuid,
  action text not null,        -- 'view_file','download_report','view_chart_note','update_finding', ...
  entity text,
  entity_id uuid,
  ip inet,
  at timestamptz default now()
);

-- ---------- REFERENCE DATA (no org_id; read-only for users) ----------
create table ref_ncci_ptp (col1 text, col2 text, effective date, deletion date, modifier_indicator smallint, rationale text, version text);
create table ref_ncci_mue (cpt text, mue_value int, mai smallint, rationale text, version text);
create table ref_mpfs (year int, locality text, cpt text, modifier text, nonfacility_rate numeric(10,2), facility_rate numeric(10,2), global_days text, mult_proc_indicator text, version text);
create table ref_em_benchmarks (year int, specialty text, cpt text, share_pct numeric(5,2), version text);
create table ref_carc_rarc (code text, code_type text check (code_type in ('CARC','RARC')), description text, category text, preventable boolean, version text);
create table ref_icd10 (code text primary key, description text, billable boolean, effective date, deletion date, is_unspecified boolean, version text);
create table ref_hcpcs (code text primary key, status text, effective date, deletion date, version text);
create table ref_leie (last_name text, first_name text, mid_name text, npi text, dob date, excl_type text, excl_date date, reinstate_date date, state text, version text);
create table ref_lcd_codes (lcd_id text, cpt text, icd10 text, covered boolean, effective date, version text);

-- ---------- INDEXES --------------------------------------------------
create index on profiles(org_id);
create index on providers(org_id);
create index on files(org_id);
create index on claims(org_id);
create index on claims(dos);
create index on claims(patient_hash);
create index on claim_lines(org_id);
create index on claim_lines(claim_id);
create index on claim_lines(cpt);
create index on remits(org_id);
create index on remits(claim_line_id);
create index on denials(org_id);
create index on audit_runs(org_id);
create index on engine_jobs(run_id);
create index on findings(run_id, engine);
create index on findings(org_id);
create index on sample_encounters(run_id);
create index on audit_log(org_id, at);
create index on ref_ncci_ptp(col1, col2);
create index on ref_ncci_mue(cpt);
create index on ref_mpfs(year, locality, cpt);
create index on ref_carc_rarc(code, code_type);
create index on ref_leie(last_name, first_name);
create index on ref_lcd_codes(cpt);

-- ---------- RLS HELPER FUNCTIONS -------------------------------------
create or replace function public.current_app_role() returns app_role
language sql stable security definer set search_path = public as $$
  select role from profiles where id = auth.uid()
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'admin' from profiles where id = auth.uid()), false)
$$;

create or replace function public.is_internal_reviewer() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role in ('coder','admin') from profiles where id = auth.uid()), false)
$$;

-- member of org, assigned to org, or admin (PRD section 6 "RLS pattern")
create or replace function public.is_member(target_org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles p where p.id = auth.uid() and p.org_id = target_org)
      or exists (select 1 from org_assignments a where a.user_id = auth.uid() and a.org_id = target_org)
      or exists (select 1 from profiles p where p.id = auth.uid() and p.role = 'admin');
$$;

-- PHI access: member AND not sales
create or replace function public.can_see_phi(target_org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_member(target_org)
     and coalesce(public.current_app_role() <> 'sales', false);
$$;

-- practice_owner of this org
create or replace function public.is_org_owner(target_org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles p where p.id = auth.uid()
                 and p.org_id = target_org and p.role = 'practice_owner');
$$;

-- practice_owner or practice_member of this org
create or replace function public.is_practice_user(target_org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles p where p.id = auth.uid()
                 and p.org_id = target_org and p.role in ('practice_owner','practice_member'));
$$;

-- ---------- ENABLE RLS ON EVERY TABLE --------------------------------
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- ---------- READ POLICIES --------------------------------------------
-- PHI tables: members only, never sales.
-- NOTE: 'findings' is treated as PHI (safe default) until the PRD question
-- "can sales read findings?" is answered.
do $$
declare t text;
begin
  foreach t in array array['files','claims','claim_lines','remits','denials','staff_roster',
                           'sample_encounters','chart_notes','ai_reviews','findings'] loop
    execute format(
      'create policy %I on public.%I for select to authenticated using (public.can_see_phi(org_id))',
      t || '_read', t);
  end loop;
end $$;

-- Aggregate / non-PHI org tables: any member incl. assigned sales
do $$
declare t text;
begin
  foreach t in array array['locations','providers','payers','baa_agreements','questionnaire_responses',
                           'audit_runs','engine_jobs','provider_scores','reports','exclusion_checks',
                           'ar_snapshots','invitations','deletion_requests'] loop
    execute format(
      'create policy %I on public.%I for select to authenticated using (public.is_member(org_id))',
      t || '_read', t);
  end loop;
end $$;

create policy organizations_read on organizations for select to authenticated
  using (public.is_member(id));

create policy profiles_read on profiles for select to authenticated
  using (id = auth.uid() or public.is_member(org_id));

create policy org_assignments_read on org_assignments for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

create policy provider_locations_read on provider_locations for select to authenticated
  using (exists (select 1 from providers p where p.id = provider_id and public.is_member(p.org_id)));

-- null org_id = global template / Medicare rates
create policy fee_schedules_read on fee_schedules for select to authenticated
  using (org_id is null or public.is_member(org_id));
create policy column_mappings_read on column_mappings for select to authenticated
  using (org_id is null or public.is_member(org_id));

-- Internal QA notes: coders/admins only (practice users must not see them)
create policy qa_reviews_read on qa_reviews for select to authenticated
  using (public.is_internal_reviewer() and public.is_member(org_id));

-- Admin-only tables
create policy audit_log_read on audit_log for select to authenticated using (public.is_admin());
create policy engine_settings_read on engine_settings for select to authenticated using (public.is_admin());
create policy prompt_versions_read on prompt_versions for select to authenticated using (public.is_admin());
create policy crm_sync_log_read on crm_sync_log for select to authenticated using (public.is_admin());

-- Reference data + help content: readable by all signed-in users
do $$
declare t text;
begin
  foreach t in array array['ref_ncci_ptp','ref_ncci_mue','ref_mpfs','ref_em_benchmarks','ref_carc_rarc',
                           'ref_icd10','ref_hcpcs','ref_leie','ref_lcd_codes','help_articles','specialty_rules'] loop
    execute format('create policy %I on public.%I for select to authenticated using (true)', t || '_read', t);
  end loop;
end $$;

-- ---------- WRITE POLICIES (small set for onboarding screens) --------
-- Everything else (claims, findings, AI, reports...) is written ONLY by
-- Edge Functions using the service role, which bypasses RLS.
create policy providers_owner_write on providers for all to authenticated
  using (public.is_org_owner(org_id)) with check (public.is_org_owner(org_id));
create policy locations_owner_write on locations for all to authenticated
  using (public.is_org_owner(org_id)) with check (public.is_org_owner(org_id));
create policy provider_locations_owner_write on provider_locations for all to authenticated
  using (exists (select 1 from providers p where p.id = provider_id and public.is_org_owner(p.org_id)))
  with check (exists (select 1 from providers p where p.id = provider_id and public.is_org_owner(p.org_id)));
create policy questionnaire_practice_write on questionnaire_responses for all to authenticated
  using (public.is_practice_user(org_id)) with check (public.is_practice_user(org_id));
create policy profiles_self_update on profiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid() and role = (select p.role from profiles p where p.id = auth.uid())
              and org_id = (select p.org_id from profiles p where p.id = auth.uid()));

-- ---------- AUDIT LOG IS APPEND-ONLY (even for service role) ---------
create or replace function public.block_audit_log_changes() returns trigger
language plpgsql as $$
begin
  raise exception 'audit_log is append-only';
end $$;

create trigger audit_log_no_update_delete
  before update or delete on audit_log
  for each row execute function public.block_audit_log_changes();

revoke update, delete on public.audit_log from authenticated, anon;
