-- CI-only disposable DB: role x table x action isolation matrix (synthetic rows, everything rolled back).
-- Personas: practice A owner/member (own org), practice B owner/member, coder assigned to A, coder not
-- assigned, sales, admin, anonymous. Every probe targets practice A's synthetic rows. Each probe runs in a
-- subtransaction that is always undone, so probes never affect each other.
-- Output: one row per probe (persona, object, action, result, expected, verdict); fails at the end if any FAIL.
\set ON_ERROR_STOP 1
begin;
set local search_path = public, extensions;

-- Denial counts aggregate (0211): service role only; anonymous and signed-in browser roles cannot execute it.
DO $$ BEGIN
 IF to_regprocedure('public.report_denial_counts_0211(uuid)') IS NOT NULL THEN
  IF has_function_privilege('anon','public.report_denial_counts_0211(uuid)','EXECUTE') OR has_function_privilege('authenticated','public.report_denial_counts_0211(uuid)','EXECUTE') THEN RAISE EXCEPTION 'DENIAL_COUNTS_BROWSER_EXECUTE'; END IF;
  IF NOT has_function_privilege('service_role','public.report_denial_counts_0211(uuid)','EXECUTE') THEN RAISE EXCEPTION 'DENIAL_COUNTS_SERVER_EXECUTE_REQUIRED'; END IF;
 END IF;
END $$;

-- Retention worker capabilities stay server-only; admins may read status, never invoke a purge.
DO $$ DECLARE f regprocedure; r text; BEGIN
 FOREACH f IN ARRAY ARRAY[to_regprocedure('public.purge_practice_data(uuid,text,uuid)'),
  to_regprocedure('public.retention_finish_batch(uuid,text[],boolean)'),to_regprocedure('public.retention_work(boolean,uuid)'),
  to_regprocedure('public.retention_inventory()'),to_regprocedure('public.retention_touch()'),to_regprocedure('public.retention_has_detail(jsonb)')] LOOP
  IF f IS NOT NULL THEN
   FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
    IF has_function_privilege(r,f,'EXECUTE') THEN RAISE EXCEPTION 'RETENTION_BROWSER_EXECUTE'; END IF;
   END LOOP;
   IF NOT has_function_privilege('service_role',f,'EXECUTE') THEN RAISE EXCEPTION 'RETENTION_WORKER_REQUIRED'; END IF;
  END IF;
 END LOOP;
 IF to_regprocedure('public.admin_retention_status()') IS NOT NULL AND has_function_privilege('anon','public.admin_retention_status()','EXECUTE') THEN RAISE EXCEPTION 'RETENTION_ANON_STATUS'; END IF;
 IF to_regclass('public.retention_purges') IS NOT NULL THEN
  IF has_table_privilege('anon','public.retention_purges','SELECT') OR has_table_privilege('authenticated','public.retention_purges','INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'RETENTION_UNSAFE_TABLE_ACCESS'; END IF;
  IF NOT(SELECT relrowsecurity FROM pg_class WHERE oid='public.retention_purges'::regclass) THEN RAISE EXCEPTION 'RETENTION_RLS_REQUIRED'; END IF;
 END IF;
END $$;

-- Supplemental records and private helper remain worker-only, including for staff.
DO $$ DECLARE r text; t text; BEGIN
 FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
  IF to_regprocedure('public._supplemental_enabled(uuid)') IS NOT NULL AND has_function_privilege(r,'public._supplemental_enabled(uuid)','EXECUTE') THEN RAISE EXCEPTION 'SUPPLEMENTAL_HELPER_BROWSER_EXECUTE'; END IF;
  IF to_regprocedure('public.report_follow_up_date_0187(text,date,date)') IS NOT NULL AND has_function_privilege(r,'public.report_follow_up_date_0187(text,date,date)','EXECUTE') THEN RAISE EXCEPTION 'REPORT_TIMING_HELPER_BROWSER_EXECUTE'; END IF;
  IF to_regprocedure('public.report_input_snapshot_0187()') IS NOT NULL AND has_function_privilege(r,'public.report_input_snapshot_0187()','EXECUTE') THEN RAISE EXCEPTION 'REPORT_SNAPSHOT_HELPER_BROWSER_EXECUTE'; END IF;
  FOREACH t IN ARRAY ARRAY['rejection_events','patient_ar_snapshots'] LOOP
   IF to_regclass('public.'||t) IS NOT NULL AND has_table_privilege(r,'public.'||t,'SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'SUPPLEMENTAL_BROWSER_ACCESS'; END IF;
  END LOOP;
 END LOOP;
END $$;

-- Background uploads are worker-only; proposals are checked once installed.
DO $$ DECLARE name text; r text; f regprocedure; BEGIN
 FOREACH name IN ARRAY ARRAY['upload_background_ready()','claim_next_background_upload()',
   'upload_queue_payment_relinks(uuid)','upload_refresh_archive(uuid)','upload_wake_worker()'] LOOP
  f:=to_regprocedure('public.'||name);
  IF f IS NOT NULL THEN
   FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
    IF has_function_privilege(r,f,'EXECUTE') THEN RAISE EXCEPTION 'UPLOAD_QUEUE_BROWSER_EXECUTE'; END IF;
   END LOOP;
   IF NOT has_function_privilege('service_role',f,'EXECUTE') THEN RAISE EXCEPTION 'UPLOAD_QUEUE_SERVER_EXECUTE_REQUIRED'; END IF;
  END IF;
 END LOOP;
END $$;

-- Appeals' reviewed staff-only migration must not leave RLS-bypassing table privileges.
DO $$ DECLARE t text; r text; BEGIN
 FOREACH t IN ARRAY ARRAY['appeals','appeal_status_events'] LOOP
  FOREACH r IN ARRAY ARRAY['anon','authenticated','sandbox_exec'] LOOP
   IF has_table_privilege(r,'public.'||t,'TRUNCATE,TRIGGER,REFERENCES') THEN
    RAISE EXCEPTION 'APPEALS_UNSAFE_TABLE_PRIVILEGE';
   END IF;
  END LOOP;
 END LOOP;
END $$;

-- Monthly dispatch and activity history are worker-only; activity RPC is authenticated-only.
DO $$ DECLARE r text; t text; f regprocedure; BEGIN
 FOREACH t IN ARRAY ARRAY['monitoring_dispatch_months','security_session_activity'] LOOP
  IF to_regclass('public.'||t) IS NOT NULL THEN
   IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid=to_regclass('public.'||t)) THEN RAISE EXCEPTION 'WORKER_HISTORY_RLS_REQUIRED'; END IF;
   FOREACH r IN ARRAY ARRAY['anon','authenticated','sandbox_exec'] LOOP
    IF has_table_privilege(r,'public.'||t,'SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'WORKER_HISTORY_BROWSER_ACCESS'; END IF;
   END LOOP;
  END IF;
 END LOOP;
 f:=to_regprocedure('public.monitoring_dispatch_due()');
 IF f IS NOT NULL THEN
  FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
   IF has_function_privilege(r,f,'EXECUTE') THEN RAISE EXCEPTION 'MONITORING_BROWSER_EXECUTE'; END IF;
  END LOOP;
  IF NOT has_function_privilege('service_role',f,'EXECUTE') THEN RAISE EXCEPTION 'MONITORING_SERVER_EXECUTE_REQUIRED'; END IF;
 END IF;
 f:=to_regprocedure('public.security_note_activity()');
 IF f IS NOT NULL THEN
  FOREACH r IN ARRAY ARRAY['anon','service_role'] LOOP
   IF has_function_privilege(r,f,'EXECUTE') THEN RAISE EXCEPTION 'ACTIVITY_WRONG_ROLE_EXECUTE'; END IF;
  END LOOP;
  IF NOT has_function_privilege('authenticated',f,'EXECUTE') THEN RAISE EXCEPTION 'ACTIVITY_AUTH_EXECUTE_REQUIRED'; END IF;
 END IF;
END $$;

-- Pending booking intake/dispatch is server-only even when visitors can open the form.
DO $$ DECLARE r text; f regprocedure; BEGIN
 FOREACH r IN ARRAY ARRAY['anon','authenticated','sandbox_exec'] LOOP
  f:=to_regprocedure('public.call_request_submit(jsonb,uuid,uuid,text)');
  IF f IS NOT NULL AND has_function_privilege(r,f,'EXECUTE') THEN RAISE EXCEPTION 'CALL_INTAKE_BROWSER_EXECUTE'; END IF;
  f:=to_regprocedure('public.call_request_email_claim(bigint)');
  IF f IS NOT NULL AND has_function_privilege(r,f,'EXECUTE') THEN RAISE EXCEPTION 'CALL_EMAIL_BROWSER_EXECUTE'; END IF;
  IF to_regclass('public.call_request_email_leases') IS NOT NULL AND has_table_privilege(r,'public.call_request_email_leases','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'CALL_LEASE_BROWSER_ACCESS'; END IF;
 END LOOP;
 IF to_regclass('public.call_requests') IS NOT NULL THEN
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.call_requests'::regclass)
     OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.call_request_email_leases'::regclass)
  THEN RAISE EXCEPTION 'CALL_TABLE_RLS_REQUIRED'; END IF;
  IF EXISTS (SELECT 1 FROM pg_class c CROSS JOIN LATERAL aclexplode(c.relacl) a
    WHERE c.oid IN ('public.call_requests'::regclass,'public.call_request_email_leases'::regclass)
      AND (a.grantee=0 OR pg_get_userbyid(a.grantee) IN ('anon','sandbox_exec')))
  THEN RAISE EXCEPTION 'CALL_UNWANTED_DIRECT_GRANT'; END IF;
  IF has_table_privilege('authenticated','public.call_requests','INSERT,UPDATE,DELETE')
     OR NOT has_column_privilege('authenticated','public.call_requests','status','UPDATE')
     OR NOT has_column_privilege('authenticated','public.call_requests','updated_at','UPDATE')
  THEN RAISE EXCEPTION 'CALL_ADMIN_COLUMN_GRANTS'; END IF;
 END IF;
END $$;

-- Built-in booking (0199): server-only functions, admin-only settings, one booking per slot.
DO $$ DECLARE r text; f text; BEGIN
 IF to_regclass('public.booking_settings') IS NOT NULL THEN
  FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
   FOREACH f IN ARRAY ARRAY['public.booking_open_slots(date,date)','public.booking_availability(date,date,uuid)','public.booking_queue_emails(uuid,text,uuid)','public.call_book(jsonb,uuid,uuid)','public.call_reschedule(uuid,jsonb,uuid,uuid)','public.call_cancel(uuid,uuid,uuid)'] LOOP
    IF has_function_privilege(r,to_regprocedure(f),'EXECUTE') THEN RAISE EXCEPTION 'BOOKING_BROWSER_EXECUTE %', f; END IF;
   END LOOP;
   IF r = 'anon' AND (has_function_privilege(r,'public.call_set_status(uuid,text)','EXECUTE') OR has_function_privilege(r,'public.booking_settings_save(jsonb)','EXECUTE')) THEN RAISE EXCEPTION 'BOOKING_ADMIN_FN_EXECUTE'; END IF;
   IF has_table_privilege(r,'public.booking_settings','INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'BOOKING_SETTINGS_DIRECT_WRITE'; END IF;
  END LOOP;
  IF has_table_privilege('anon','public.booking_settings','SELECT') THEN RAISE EXCEPTION 'BOOKING_SETTINGS_ANON_READ'; END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.booking_settings'::regclass) THEN RAISE EXCEPTION 'BOOKING_SETTINGS_RLS_REQUIRED'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname='public' AND indexname='call_requests_one_booked_slot') THEN RAISE EXCEPTION 'BOOKING_SLOT_UNIQUE_MISSING'; END IF;
 END IF;
END $$;

-- 0202 trends backfill: the backfill writer is never callable by browser roles; the read helpers are never callable by anon.
DO $$
DECLARE r text;
BEGIN
 IF to_regprocedure('public.monitoring_backfill_from_audit(uuid)') IS NOT NULL THEN
  FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
   IF has_function_privilege(r,'public.monitoring_backfill_from_audit(uuid)','EXECUTE') THEN RAISE EXCEPTION 'TRENDS_BACKFILL_BROWSER_EXECUTE %', r; END IF;
  END LOOP;
  IF has_function_privilege('anon','public.audit_run_published(uuid)','EXECUTE') OR has_function_privilege('anon','public.monitoring_backfill_visible(uuid,date)','EXECUTE') THEN RAISE EXCEPTION 'TRENDS_HELPER_ANON_EXECUTE'; END IF;
  IF NOT has_function_privilege('authenticated','public.audit_run_published(uuid)','EXECUTE') THEN RAISE EXCEPTION 'TRENDS_HELPER_AUTH_MISSING'; END IF;
 END IF;
END $$;

-- Proposed consumed upload-opening proofs must never be accessible to browser roles.
DO $$ DECLARE r text; BEGIN
 IF to_regclass('public.admin_upload_open_proofs') IS NOT NULL THEN
  FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
   IF has_table_privilege(r,'public.admin_upload_open_proofs','SELECT,INSERT,UPDATE,DELETE') THEN
    RAISE EXCEPTION 'UPLOAD_OPEN_PROOF_BROWSER_GRANT';
   END IF;
  END LOOP;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.admin_upload_open_proofs'::regclass) THEN
   RAISE EXCEPTION 'UPLOAD_OPEN_PROOF_RLS_REQUIRED';
  END IF;
 END IF;
END $$;

-- Proposed trusted summary attestations can never be forged by browser roles.
DO $$ DECLARE r text; f regprocedure;
BEGIN
 f := to_regprocedure('public.record_summary_prompt_test(uuid,text,boolean,integer,integer)');
 IF f IS NOT NULL THEN
  FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
   IF has_function_privilege(r,f,'EXECUTE') THEN
    RAISE EXCEPTION 'SUMMARY_ATTESTATION_BROWSER_EXECUTE';
   END IF;
   IF has_table_privilege(r,'public.summary_prompt_tests','INSERT,UPDATE,DELETE') THEN
    RAISE EXCEPTION 'SUMMARY_ATTESTATION_BROWSER_WRITE';
   END IF;
  END LOOP;
  IF NOT has_function_privilege('service_role',f,'EXECUTE') THEN
   RAISE EXCEPTION 'SUMMARY_ATTESTATION_SERVER_EXECUTE_REQUIRED';
  END IF;
 END IF;
END $$;

-- Financial archive contains synthetic snapshots but never grants browser access.
DO $$ DECLARE r text; BEGIN
 IF to_regclass('public.ledger_archive_20261110') IS NOT NULL THEN
  FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
   IF has_table_privilege(r,'public.ledger_archive_20261110','SELECT,INSERT,UPDATE,DELETE')
   THEN RAISE EXCEPTION 'LEDGER_ARCHIVE_BROWSER_GRANT'; END IF;
  END LOOP;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.ledger_archive_20261110'::regclass)
  THEN RAISE EXCEPTION 'LEDGER_ARCHIVE_RLS_REQUIRED'; END IF;
 END IF;
END $$;

create temporary table iso_p(label text primary key, id uuid, sess uuid, role app_role, org text);
create temporary table iso_org(label text primary key, id uuid);
create temporary table iso_seed(tbl text primary key, ctid_txt text, cols text, vals text, has_org boolean, phi boolean);
create temporary table iso_results(persona text, object text, action text, result text, expected text, verdict text);
grant all on iso_p, iso_org, iso_seed, iso_results to anon, authenticated;

insert into iso_org values ('A', gen_random_uuid()), ('B', gen_random_uuid()), ('staff', gen_random_uuid());
insert into organizations(id, name, is_test, is_internal) select id, 'Synthetic Isolation ' || label, true, label = 'staff' from iso_org;
insert into iso_p(label, role, org) values
 ('owner_A','practice_owner','A'), ('member_A','practice_member','A'),
 ('owner_B','practice_owner','B'), ('member_B','practice_member','B'),
 ('coder_assigned','coder','staff'), ('coder_unassigned','coder','staff'),
 ('sales','sales','staff'), ('admin','admin','staff');
update iso_p set id = gen_random_uuid(), sess = gen_random_uuid();
insert into auth.users(id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_user_meta_data, created_at, updated_at)
 select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', id || '@isolation.invalid', '', now(), '{}', now(), now() from iso_p;
insert into profiles(id, org_id, full_name, role)
 select p.id, o.id, 'Synthetic ' || p.label, p.role from iso_p p left join iso_org o on o.label = p.org
 on conflict (id) do update set org_id = excluded.org_id, role = excluded.role, full_name = excluded.full_name;
insert into auth.sessions(id, user_id, created_at, updated_at, aal) select sess, id, now(), now(), 'aal2' from iso_p;
insert into org_assignments(user_id, org_id, assignment) select p.id, o.id, 'coder' from iso_p p, iso_org o where p.label = 'coder_assigned' and o.label = 'A';

-- Hand-written synthetic rows for tables whose CHECK rules the generic seed cannot satisfy (A = :A placeholder).
create temporary table iso_override(tbl text primary key, cols text, vals text, has_org boolean);
insert into iso_override values
 ('connections', 'org_id,type,vendor', ':A,''sftp'',''Synthetic vendor''', true),
 ('enterprise_clients', 'org_id,group_id', ':A,gen_random_uuid()', true),
 ('enterprise_pdf_links', 'token_hash,key_id,org_id,report_id', 'repeat(''a'',64),gen_random_uuid(),:A,gen_random_uuid()', true),
 ('enterprise_webhooks', 'org_id,url,events,secret_enc', ':A,''https://example.invalid/hook'',''{report.published}''::text[],''x''', true),
 ('feature_flags', 'flag', '''iso_synthetic_flag''', false),
 ('organization_api_keys', 'org_id,name,key_hash,scopes,expires_at', ':A,''Synthetic key'',repeat(''b'',64),''{reports:read}''::text[],now() + interval ''1 day''', true),
 ('scrub_payer_policies', 'org_id,payer_id,cpt,auth_required,filing_days,effective,source', ':A,gen_random_uuid(),''99213'',false,90,current_date,''Synthetic policy''', true),
 ('server_errors', 'source,fn,code,org_id', '''test'',''iso'',''iso'',:A', true),
 -- CHECK pins this table to the Summit TEST organization, so its row cannot belong to practice A.
 ('summit_demo_batches', 'org_id,previous_plan', '''5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd''::uuid,''free''', false);

-- Generic seed: one synthetic row per public table, owned by practice A. Replica mode skips FK/trigger side effects.
set local session_replication_role = replica;
do $$
declare t record; c record; cols text; vals text; v text; lit text; a uuid := (select id from iso_org where label='A');
  owner uuid := (select id from iso_p where label='owner_A'); ct text; has_org boolean; phi boolean; ov record;
begin
 for t in select tablename from pg_tables where schemaname='public' and tablename not in ('profiles','organizations','org_assignments') order by 1 loop
  cols := ''; vals := ''; has_org := false;
  for c in select column_name, data_type, udt_name, is_nullable, column_default, is_generated, is_identity, identity_generation
           from information_schema.columns where table_schema='public' and table_name=t.tablename order by ordinal_position loop
   if c.is_generated = 'ALWAYS' or c.identity_generation = 'ALWAYS' then continue; end if;
   if c.column_name = 'org_id' then has_org := true; v := quote_literal(a) || '::uuid';
   elsif c.column_name in ('user_id','created_by','author_id','invited_by','actor_id','owner_id','requested_by') and c.udt_name='uuid' then v := quote_literal(owner) || '::uuid';
   elsif c.is_nullable = 'NO' and c.column_default is null then
    lit := (select substring(pg_get_constraintdef(k.oid) from c.column_name || '[^'']*''([^'']*)''')
              from pg_constraint k where k.conrelid = ('public.' || quote_ident(t.tablename))::regclass and k.contype='c'
               and pg_get_constraintdef(k.oid) ~ ('\m' || c.column_name || '\M') limit 1);
    v := case
     when c.data_type = 'USER-DEFINED' then quote_literal((select enumlabel from pg_enum where enumtypid = c.udt_name::regtype order by enumsortorder limit 1)) || '::' || c.udt_name
     when c.data_type = 'ARRAY' then quote_literal('{}') || '::' || substr(c.udt_name, 2) || '[]'
     when c.udt_name = 'uuid' then 'gen_random_uuid()'
     when c.udt_name in ('text','varchar','bpchar','citext') then quote_literal(coalesce(lit, 'x'))
     when c.udt_name in ('int2','int4','int8','numeric','float4','float8') then coalesce(case when lit ~ '^-?[0-9.]+$' then lit end, '1')
     when c.udt_name = 'bool' then 'false'
     when c.udt_name = 'date' then 'current_date'
     when c.udt_name in ('timestamptz','timestamp') then 'now()'
     when c.udt_name in ('jsonb','json') then quote_literal('{}') || '::' || c.udt_name
     when c.udt_name = 'inet' then '''127.0.0.1''::inet'
     when c.udt_name = 'bytea' then '''\x00''::bytea'
     else 'null' end;
   else continue; end if;
   cols := cols || case when cols = '' then '' else ',' end || quote_ident(c.column_name);
   vals := vals || case when vals = '' then '' else ',' end || v;
  end loop;
  phi := t.tablename = 'chart_notes' or t.tablename !~ '^ref_' and exists (select 1 from information_schema.columns where table_schema='public' and table_name=t.tablename
           and column_name in ('claim_number','claim_ref','patient_hash','patient_name','member_id','dob','dos','note_text'));
  select * into ov from iso_override o where o.tbl = t.tablename;
  if found then vals := replace(ov.vals, ':A', quote_literal(a) || '::uuid'); cols := ov.cols; has_org := ov.has_org; end if;
  begin
   if cols = '' then execute format('insert into public.%I default values returning ctid::text', t.tablename) into ct;
   else execute format('insert into public.%I (%s) values (%s) returning ctid::text', t.tablename, cols, vals) into ct; end if;
   insert into iso_seed values (t.tablename, ct, cols, vals, has_org, phi);
  exception when others then
   insert into iso_results values ('setup', t.tablename, 'seed', 'not seeded: ' || sqlstate, 'seeded', 'SKIP');
  end;
 end loop;
end $$;

-- Coherent synthetic rows for the function and rule probes (C, F#1, F#3).
create temporary table iso_ids(k text primary key, id uuid);
grant all on iso_ids to anon, authenticated;
insert into iso_ids values ('run_pub', gen_random_uuid()), ('run_unpub', gen_random_uuid()), ('ticket', gen_random_uuid()), ('report', gen_random_uuid());
insert into audit_runs(id, org_id, tier, status, monitoring_month) select (select id from iso_ids where k='run_pub'), id, 1, 'complete', date '2026-09-01' from iso_org where label='A';
insert into audit_runs(id, org_id, tier, status, monitoring_month) select (select id from iso_ids where k='run_unpub'), id, 1, 'complete', date '2026-10-01' from iso_org where label='A';
insert into reports(id, run_id, org_id, payload, published_at) select (select id from iso_ids where k='report'), (select id from iso_ids where k='run_pub'), id, '{}'::jsonb, now() from iso_org where label='A';
insert into monitoring_alerts(org_id, month, metric, rule, severity, status, suggested_action) select id, date '2026-10-01', 'denial_rate', 'target', 'medium', 'open', 'Synthetic' from iso_org where label='A';
insert into monitoring_alerts(org_id, month, metric, rule, severity, status, suggested_action) select id, date '2026-09-01', 'denial_rate', 'target', 'medium', 'open', 'Synthetic' from iso_org where label='A';
insert into support_tickets(id, org_id, created_by, subject, status) select (select id from iso_ids where k='ticket'), id, (select id from iso_p where label='owner_A'), 'Synthetic', 'open' from iso_org where label='A';
-- Point link-only rows at practice A's seeded parents so same-practice reads are meaningful (ctid changes on update).
with u as (update provider_locations pl set provider_id = (select id from providers where org_id = (select id from iso_org where label='A') limit 1)
   where pl.ctid = (select ctid_txt::tid from iso_seed where tbl='provider_locations') returning pl.ctid::text ct)
 update iso_seed s set ctid_txt = u.ct from u where s.tbl = 'provider_locations';
with u as (update support_messages m set ticket_id = (select id from iso_ids where k='ticket')
   where m.ctid = (select ctid_txt::tid from iso_seed where tbl='support_messages') returning m.ctid::text ct)
 update iso_seed s set ctid_txt = u.ct from u where s.tbl = 'support_messages';
-- Open chart-review finding so qa_record_decision is probed on a real decision, not "Finding not found".
insert into iso_ids values ('chart_finding', gen_random_uuid());
insert into findings(id, org_id, run_id, engine, category, title, direction, severity, status, dollar_impact, evidence)
 select (select id from iso_ids where k='chart_finding'), id, (select id from iso_ids where k='run_unpub'), 'chart_review', 'em', 'Synthetic chart finding', 'undercode', 'low', 'open', 10, '{}' from iso_org where label='A';
-- Q8: synthetic practice A claims with data-quality problems (missing charge, future date, paid > billed, no provider).
insert into iso_ids values ('dq_claim1', gen_random_uuid()), ('dq_claim2', gen_random_uuid());
insert into claims(id, org_id, claim_number, dos) select (select id from iso_ids where k='dq_claim1'), id, 'SYN-DQ-0001', current_date + 10 from iso_org where label='A';
insert into claims(id, org_id, claim_number, dos) select (select id from iso_ids where k='dq_claim2'), id, 'SYN-DQ-0002', current_date - 30 from iso_org where label='A';
insert into claim_lines(org_id, claim_id, cpt, charge, paid) select o.id, (select id from iso_ids where k='dq_claim1'), '99213', null, null from iso_org o where o.label='A';
insert into claim_lines(org_id, claim_id, cpt, charge, paid) select o.id, (select id from iso_ids where k='dq_claim2'), '99214', 100, 150 from iso_org o where o.label='A';
set local session_replication_role = origin;

-- Probe helper: runs one statement as a persona, always undoes it, returns rows affected or the error state.
create or replace function pg_temp.iso_probe(p_persona text, p_sql text) returns text language plpgsql as $$
declare n bigint; u record; r text;
begin
 select * into u from iso_p where label = p_persona;
 begin
  if p_persona = 'anon' then
   perform set_config('request.jwt.claims', '{"role":"anon"}', true); set local role anon;
  else
   perform set_config('request.jwt.claims', jsonb_build_object('role','authenticated','sub',u.id,'session_id',u.sess,'aal','aal2')::text, true);
   set local role authenticated;
  end if;
  execute p_sql;
  get diagnostics n = row_count;
  r := n::text;
  raise exception using errcode = 'P0999', message = r;
 exception when others then
  if sqlstate = 'P0999' then return sqlerrm; end if;
  return 'error ' || sqlstate;
 end;
end $$;
-- Like iso_probe but returns the first column of the statement's single result row as text.
create or replace function pg_temp.iso_value(p_persona text, p_sql text) returns text language plpgsql as $$
declare v text; u record;
begin
 select * into u from iso_p where label = p_persona;
 begin
  if p_persona = 'anon' then
   perform set_config('request.jwt.claims', '{"role":"anon"}', true); set local role anon;
  else
   perform set_config('request.jwt.claims', jsonb_build_object('role','authenticated','sub',u.id,'session_id',u.sess,'aal','aal2')::text, true);
   set local role authenticated;
  end if;
  execute p_sql into v;
  raise exception using errcode = 'P0999', message = coalesce(v, 'null');
 exception when others then
  if sqlstate = 'P0999' then return 'ok:' || sqlerrm; end if;
  return 'error ' || sqlstate;
 end;
end $$;

-- Table matrix. Expected rules:
--  * anonymous: no rows from any table (status_incidents only when its feature is on) and no writes;
--  * practice B, member B, unassigned coder: no rows of practice A, no writes to practice A;
--  * sales: no patient-level tables (claim numbers, service dates, patient keys, chart text);
--  * nobody writes directly except the listed self-service rules (owner: locations/payers/providers/
--    provider_locations/staff_roster; practice users: questionnaire_responses, open/close own tickets,
--    write own ticket messages). Same-org and staff reads are recorded but not asserted.
-- Same-practice reads are asserted: owner_A, member_A, coder_assigned and admin MUST see practice A's row,
-- except these (persona, table) pairs that are hidden by design, which MUST return nothing.
create temporary table iso_hidden(persona text, tbl text, why text, primary key (persona, tbl));
insert into iso_hidden select p, t, 'server-only table (no read rule)' from
 unnest(array['owner_A','member_A','coder_assigned','admin']) p,
 unnest(array['report_view_receipts','baa_acceptance_details','ai_summary_calls','assistant_usage','connection_files','enterprise_webhook_deliveries','enterprise_webhook_events','enterprise_pdf_links',
   'enterprise_webhooks','organization_api_keys','mfa_pending_setups','mfa_recovery_codes','mfa_reset_approvals','ops_alert_state',
   'rejection_events','patient_ar_snapshots','ref_leie_staging','ref_sam_staging','report_publish_locks','security_login_state','security_rate_buckets','security_revoked_sessions',
   'security_session_proofs','security_session_activity','monitoring_dispatch_months','signup_attempts','staff_mfa_state','overturn_rates','call_request_email_leases',
   'ref_leie','ref_mpfs','ref_ncci_mue','ref_ncci_ptp','ref_carc_rarc','ref_em_benchmarks','ref_hcpcs','ref_icd10','ref_lcd_codes','ref_clfs','ref_vaccines']) t;
insert into iso_hidden select p, t, 'admin-only' from unnest(array['owner_A','member_A','coder_assigned']) p,
 unnest(array['audit_log','call_requests','conversion_events','email_outbox','engine_settings','exclusion_clearances','prompt_versions','prompt_regressions',
   'ref_datasets','ref_icd10_release_codes','ref_icd10_releases','ref_reload_runs','ref_sam','security_events','tier2_cancel_reasons',
   'enterprise_accounts','enterprise_memberships','partner_brands','feature_flags','server_errors','summit_demo_batches','free_audit_fingerprints','free_audit_reviews','recovery_limits','summary_prompt_tests','leie_activation_approvals','specialty_rules','fix_templates']) t;
-- The generic seed makes owner_A the member on the synthetic group membership row, so owner_A must see it.
delete from iso_hidden where persona = 'owner_A' and tbl = 'enterprise_memberships';
insert into iso_hidden select p, t, 'staff-only or published-only for practices' from unnest(array['owner_A','member_A']) p,
 unnest(array['appeals','appeal_status_events','exclusion_checks','qa_reviews','qa_review_sessions','contract_line_calculations','monthly_metrics','npi_lookups']) t;
insert into iso_hidden values ('member_A','connections','owner or admin only'), ('coder_assigned','connections','owner or admin only'),
 ('member_A','sync_runs','owner or admin only'), ('coder_assigned','sync_runs','owner or admin only'),
 ('coder_assigned','qa_review_sessions','another coder''s session'), ('coder_assigned','support_tickets','help desk is support staff only'),
 ('coder_assigned','support_messages','help desk is support staff only');
grant all on iso_hidden to anon, authenticated;

do $$
declare s record; p text; res text; allowed_write boolean; tbl_rows bigint;
  insiders text[] := array['owner_A','member_A','coder_assigned','admin'];
  outsiders text[] := array['owner_B','member_B','coder_unassigned','anon'];
  personas text[] := array['owner_A','member_A','owner_B','member_B','coder_assigned','coder_unassigned','sales','admin','anon'];
  act text; sqltxt text;
begin
 for s in select * from iso_seed order by tbl loop
  foreach p in array personas loop
   foreach act in array array['select','insert','update','delete'] loop
    sqltxt := case act
     when 'select' then format('select 1 from public.%I where %s', s.tbl, case when s.has_org then 'org_id = (select id from iso_org where label=''A'')' else 'true' end)
     when 'insert' then case when s.cols = '' then format('insert into public.%I default values', s.tbl) else format('insert into public.%I (%s) values (%s)', s.tbl, s.cols, s.vals) end
     when 'update' then format('update public.%I set %I = %I where ctid = %L::tid', s.tbl,
          (select column_name from information_schema.columns where table_schema='public' and table_name=s.tbl and column_name <> 'id' and is_generated='NEVER' order by ordinal_position limit 1),
          (select column_name from information_schema.columns where table_schema='public' and table_name=s.tbl and column_name <> 'id' and is_generated='NEVER' order by ordinal_position limit 1), s.ctid_txt)
     else format('delete from public.%I where ctid = %L::tid', s.tbl, s.ctid_txt) end;
    res := pg_temp.iso_probe(p, sqltxt);
    allowed_write := (p = 'owner_A' and s.tbl in ('locations','payers','providers','provider_locations','staff_roster','questionnaire_responses'))
      or (p = 'member_A' and s.tbl = 'questionnaire_responses')
      or (p in ('owner_A','member_A') and s.tbl in ('support_tickets','support_messages') and act = 'insert');
    insert into iso_results values (p, s.tbl, act, res,
     case
      when act = 'select' and (p = any(outsiders) and (s.has_org or p = 'anon')) and s.tbl <> 'status_incidents' then 'none'
      when act = 'select' and p = 'sales' and s.phi then 'none'
      when act = 'select' and p = any(insiders) then
        case when exists (select 1 from iso_hidden h where h.persona = p and h.tbl = s.tbl) then 'none' else 'rows' end
      when act = 'select' then 'not asserted'
      when allowed_write then 'allowed'
      when s.tbl = 'support_tickets' and act = 'update' then 'see ticket rule'
      when s.tbl = 'profiles' then 'see profile rule'
      else 'none' end,
     null);
   end loop;
  end loop;
 end loop;
 update iso_results set verdict = case
   when expected = 'none' then case when result ~ '^[0-9]+$' and result::bigint > 0 then 'FAIL' else 'pass' end
   when expected = 'rows' then case when result ~ '^[1-9]' then 'pass' else 'FAIL' end
   when expected = 'allowed' then case when result ~ '^[0-9]+$' and result::bigint > 0 then 'pass' else 'info: blocked (' || result || ')' end
   else 'info' end
  where verdict is null;
end $$;

-- Rule probes for the reviewed findings.
do $$
declare p text; r text; a uuid := (select id from iso_org where label='A'); tk uuid := (select id from iso_ids where k='ticket');
begin
 -- C: sales must not see an alert for an unpublished month; practice sees only published months.
 foreach p in array array['sales','owner_A','owner_B','coder_unassigned','anon'] loop
  r := pg_temp.iso_probe(p, format('select 1 from monitoring_alerts where org_id=%L and month=date ''2026-10-01''', a));
  insert into iso_results values (p, 'monitoring_alerts (unpublished month)', 'select', r, 'none', case when r ~ '^[1-9]' then 'FAIL' else 'pass' end);
 end loop;
 -- D: own profile may change full_name/phone only.
 foreach p in array array['owner_A','member_A','sales','coder_assigned'] loop
  r := pg_temp.iso_probe(p, 'update profiles set created_at = now() - interval ''1 year'' where id = auth.uid()');
  insert into iso_results values (p, 'profiles (own created_at)', 'update', r, 'none', case when r ~ '^[1-9]' then 'FAIL' else 'pass' end);
  r := pg_temp.iso_probe(p, 'update profiles set full_name = ''Renamed'' where id = auth.uid()');
  insert into iso_results values (p, 'profiles (own full_name)', 'update', r, 'allowed', case when r ~ '^[1-9]' then 'pass' else 'info: blocked (' || r || ')' end);
  r := pg_temp.iso_probe(p, 'update profiles set role = ''admin'' where id = auth.uid()');
  insert into iso_results values (p, 'profiles (own role)', 'update', r, 'none', case when r ~ '^[1-9]' then 'FAIL' else 'pass' end);
 end loop;
 -- F#3: practice users may change only the status of their own tickets.
 foreach p in array array['owner_A','member_A','owner_B','anon'] loop
  r := pg_temp.iso_probe(p, format('update support_tickets set subject = ''Changed'' where id = %L', tk));
  insert into iso_results values (p, 'support_tickets (subject)', 'update', r, 'none', case when r ~ '^[1-9]' then 'FAIL' else 'pass' end);
  r := pg_temp.iso_probe(p, format('update support_tickets set created_by = auth.uid() where id = %L', tk));
  insert into iso_results values (p, 'support_tickets (created_by)', 'update', r, 'none', case when r ~ '^[1-9]' then 'FAIL' else 'pass' end);
  r := pg_temp.iso_probe(p, format('update support_tickets set assigned_to = auth.uid() where id = %L', tk));
  insert into iso_results values (p, 'support_tickets (assigned_to)', 'update', r, 'none', case when r ~ '^[1-9]' then 'FAIL' else 'pass' end);
  r := pg_temp.iso_probe(p, format('update support_tickets set priority = ''urgent'' where id = %L', tk));
  insert into iso_results values (p, 'support_tickets (priority)', 'update', r, 'none', case when r ~ '^[1-9]' then 'FAIL' else 'pass' end);
  r := pg_temp.iso_probe(p, format('update support_tickets set status = ''resolved'' where id = %L', tk));
  insert into iso_results values (p, 'support_tickets (status)', 'update', r, case when p like '%_A' then 'allowed' else 'none' end,
   case when p like '%_A' then case when r ~ '^[1-9]' then 'pass' else 'info: blocked (' || r || ')' end else case when r ~ '^[1-9]' then 'FAIL' else 'pass' end end);
 end loop;
 -- Q6: support is admin only; sales cannot read tickets or post replies.
 r := pg_temp.iso_probe('sales', format('select 1 from support_tickets where id = %L', tk));
 insert into iso_results values ('sales', 'support_tickets (read)', 'select', r, 'none', case when r ~ '^[1-9]' then 'FAIL' else 'pass' end);
 r := pg_temp.iso_probe('sales', format('select 1 from support_messages where ticket_id = %L', tk));
 insert into iso_results values ('sales', 'support_messages (read)', 'select', r, 'none', case when r ~ '^[1-9]' then 'FAIL' else 'pass' end);
 r := pg_temp.iso_probe('sales', format('insert into support_messages(ticket_id, author_id, body, author_name, is_staff) values (%L, auth.uid(), ''Reply'', ''S'', true)', tk));
 insert into iso_results values ('sales', 'support_messages (staff reply)', 'insert', r, 'none', case when r ~ '^[1-9]' then 'FAIL' else 'pass' end);
 r := pg_temp.iso_probe('admin', format('select 1 from support_tickets where id = %L', tk));
 insert into iso_results values ('admin', 'support_tickets (read)', 'select', r, 'rows', case when r ~ '^[1-9]' then 'pass' else 'FAIL' end);
 -- Part B: only admins can set reviewer certifications; adjustments log & reversal stay org-scoped.
 foreach p in array array['owner_A','member_A','owner_B','coder_assigned','sales','anon'] loop
  r := pg_temp.iso_value(p, format('select admin_set_user_certifications(%L::uuid, true, true)::text', (select id from iso_p where label='owner_A')));
  insert into iso_results values (p, 'fn:admin_set_user_certifications', 'execute', r, 'none', case when r like 'ERR:%' then 'pass' else 'FAIL' end);
 end loop;
 foreach p in array array['owner_B','anon'] loop
  r := pg_temp.iso_value(p, format('select count(*)::text from adjustment_log_list(%L::uuid)', (select id from iso_org where label='A')));
  insert into iso_results values (p, 'fn:adjustment_log_list (other org)', 'execute', r, 'none', case when r like 'ERR:%' or r = '0' then 'pass' else 'FAIL' end);
 end loop;
end $$;

-- Storage: no user reads files; uploads only by practice users into their own folder; reference only by admin.
insert into storage.buckets(id, name, public) values ('uploads','uploads',false), ('reference','reference',false), ('connector-drop','connector-drop',false) on conflict do nothing;
do $$
declare p text; b text; r text; a text := (select id::text from iso_org where label='A'); oid_ uuid := gen_random_uuid();
begin
 insert into storage.objects(id, bucket_id, name) values (oid_, 'uploads', a || '/seed.csv');
 foreach p in array array['owner_A','member_A','owner_B','member_B','coder_assigned','coder_unassigned','sales','admin','anon'] loop
  foreach b in array array['uploads','reference','connector-drop'] loop
   r := pg_temp.iso_probe(p, format('insert into storage.objects(bucket_id, name) values (%L, %L)', b, a || '/probe.csv'));
   insert into iso_results values (p, 'storage:' || b, 'insert', r,
    case when (b = 'uploads' and p in ('owner_A','member_A')) or (b = 'reference' and p = 'admin') then 'allowed' else 'none' end, null);
  end loop;
  r := pg_temp.iso_probe(p, format('select 1 from storage.objects where id = %L', oid_));
  insert into iso_results values (p, 'storage:uploads', 'select', r, 'none', null);
  r := pg_temp.iso_probe(p, format('update storage.objects set name = name where id = %L', oid_));
  insert into iso_results values (p, 'storage:uploads', 'update', r, 'none', null);
  r := pg_temp.iso_probe(p, format('delete from storage.objects where id = %L', oid_));
  insert into iso_results values (p, 'storage:uploads', 'delete', r, 'none', null);
 end loop;
 update iso_results set verdict = case
   when expected = 'none' then case when result ~ '^[1-9]' then 'FAIL' else 'pass' end
   else case when result ~ '^[1-9]' then 'pass' else 'info: blocked (' || result || ')' end end
  where object like 'storage:%' and verdict is null;
end $$;

-- Functions from review item A plus F#1/F#2/A8. "ok:" = call returned; "error" = refused.
do $$
declare p text; r text; f record; ok boolean; expect text;
  a uuid := (select id from iso_org where label='A'); run uuid := (select id from iso_ids where k='run_unpub');
  personas text[] := array['owner_A','member_A','owner_B','member_B','coder_assigned','coder_unassigned','sales','admin','anon'];
begin
 for f in select * from (values
   ('data_quality_issues', format('select count(*) from data_quality_issues(%L)', a), array['owner_A','member_A','coder_assigned','admin']),
   ('data_quality_report', format('select data_quality_report(%L)::text', a), array['owner_A','member_A','coder_assigned','admin','sales']),
   ('record_run_data_quality', format('select record_run_data_quality(%L)::text', run), array['admin']),
   ('qa_record_decision', format('select qa_record_decision(%L, ''accept'')', (select id from iso_ids where k='chart_finding')), array['coder_assigned','admin']),
   ('mark_note_unavailable', format('select mark_note_unavailable((select id from sample_encounters where org_id=%L limit 1))::text', a), array['owner_A','member_A']),
   ('enterprise_dashboard', format('select enterprise_dashboard((select id from enterprise_accounts limit 1))::text'), array['admin']),
   ('enterprise_findings_summary', format('select enterprise_findings_summary(%L, (select id from iso_ids where k=''report''))::text', a), array['owner_A','member_A','coder_assigned','admin']),
   ('get_setting', 'select get_setting(''uploads.max_mb'', 1)::text', array[]::text[]),
   ('ai_model_retirements', 'select count(*) from ai_model_retirements()', array[]::text[]),
   ('build_supplemental_audit', format('select build_supplemental_audit(%L)::text', run), array[]::text[]),
   ('_supplemental_enabled', format('select _supplemental_enabled(%L)::text', a), array[]::text[]),
   ('report_denial_counts_0211', format('select report_denial_counts_0211(%L)::text', run), array[]::text[]),
   ('report_follow_up_date_0187', 'select report_follow_up_date_0187(''2026-10-01'', date ''2026-10-01'', date ''2026-10-01'')::text', array[]::text[]),
   ('report_input_snapshot_0187 (direct call)', 'select report_input_snapshot_0187()::text', array[]::text[]),
   ('leie_list_fingerprint', 'select leie_list_fingerprint()::text', array[]::text[]),
   ('admin_approve_leie_activation (invalid run)', 'select admin_approve_leie_activation(gen_random_uuid(), ''Synthetic review'')::text', array[]::text[]),
   ('archive_uploaded_file (invalid file)', 'select archive_uploaded_file(gen_random_uuid(), ''synthetic.csv'', ''Duplicate'')::text', array[]::text[]),
   ('delete_file (legacy unsafe call)', 'select delete_file(gen_random_uuid())::text', array[]::text[]),
   ('support_touch_ticket (direct call)', 'select support_touch_ticket()::text', array[]::text[]),
   ('validate_provider (direct call)', 'select validate_provider()::text', array[]::text[])
  ) v(name, sqltxt, allowed) loop
  foreach p in array personas loop
   r := pg_temp.iso_value(p, f.sqltxt);
   ok := r like 'ok:%';
   expect := case when p = any(f.allowed) then 'allowed' else 'none' end;
   insert into iso_results values (p, 'fn:' || f.name, 'execute', r, expect,
    case when expect = 'none' then case when ok then 'FAIL' else 'pass' end else case when ok then 'pass' else 'info: blocked (' || r || ')' end end);
  end loop;
 end loop;
 -- F#1: only the practice itself, assigned staff, admin and sales may learn whether a month is published.
 foreach p in array personas loop
  r := pg_temp.iso_value(p, format('select monitoring_month_published(%L, date ''2026-09-01'')::text', a));
  expect := case when p in ('owner_A','member_A','coder_assigned','admin','sales') then 'allowed' else 'none' end;
  insert into iso_results values (p, 'fn:monitoring_month_published', 'execute', r, expect,
   case when expect = 'none' then case when r = 'ok:true' then 'FAIL' else 'pass' end else case when r = 'ok:true' then 'pass' else 'info: blocked (' || r || ')' end end);
 end loop;
 -- Q8: on seeded problem claims, line-level issues reach only the practice, admin and the assigned coder;
 -- the summary (counts only) also reaches sales and never carries claim numbers or service dates.
 foreach p in array personas loop
  r := pg_temp.iso_value(p, format('select count(*)::text from data_quality_issues(%L)', a));
  expect := case when p in ('owner_A','member_A','coder_assigned','admin') then 'lines' else 'no lines' end;
  insert into iso_results values (p, 'fn:data_quality_issues (seeded problems)', 'execute', r, expect,
   case when expect = 'lines' then case when r ~ '^ok:[1-9]' then 'pass' else 'FAIL' end else case when r ~ '^ok:[1-9]' then 'FAIL' else 'pass' end end);
  r := pg_temp.iso_value(p, format('select data_quality_report(%L)::text', a));
  expect := case when p in ('owner_A','member_A','coder_assigned','admin','sales') then 'counts only' else 'none' end;
  insert into iso_results values (p, 'fn:data_quality_report (seeded problems)', 'execute', r, expect,
   case when expect = 'none' then case when r like 'ok:%' then 'FAIL' else 'pass' end
        when r like 'ok:%' and (r::text ~ '"total_lines": [1-9]') and r !~ '(SYN-DQ|••••|"dos"|"claim_ref"|"line_id")' then 'pass'
        else 'FAIL' end);
 end loop;
 -- Q7: self-service writes done the way the screens do them (generic re-inserts above collide with seed keys).
 for f in select * from (values
    ('support_tickets (screen insert)', format('insert into support_tickets(org_id, subject) values (%L, ''Need help'')', a), array['owner_A','member_A']),
    ('support_messages (screen insert)', format('insert into support_messages(ticket_id, body, author_name, is_staff) values (%L, ''Hello'', ''X'', false)', (select id from iso_ids where k='ticket')), array['owner_A','member_A']),
    ('provider_locations (screen link)', format('insert into provider_locations(provider_id, location_id) select p.id, l.id from providers p, locations l where p.org_id = %L and l.org_id = %L limit 1 on conflict do nothing', a, a), array['owner_A']),
    ('payers (screen add new name)', format('insert into payers(org_id, name, payer_type, confirmed) values (%L, ''Synthetic New Payer'', ''commercial'', true)', a), array['owner_A']),
    ('providers (screen add, valid NPI)', format('insert into providers(org_id, full_name, npi, active, is_billing) values (%L, ''New Synthetic'', ''1245319599'', true, true)', a), array['owner_A'])
   ) v(name, sqltxt, allowed) loop
  foreach p in array personas loop
   r := pg_temp.iso_probe(p, f.sqltxt);
   expect := case when p = any(f.allowed) then 'allowed' else 'none' end;
   insert into iso_results values (p, f.name, 'insert', r, expect,
    case when (r ~ '^[1-9]') = (expect = 'allowed') then 'pass' else 'FAIL' end);
  end loop;
 end loop;
 -- The generic seed's synthetic question has non-list options; give it one valid answer choice.
 update questionnaire_questions set options = '[{"value":"x","label":"x"}]' where jsonb_typeof(options) <> 'array';
 foreach p in array personas loop
  r := pg_temp.iso_value(p, 'select submit_questionnaire((select jsonb_object_agg(id, options->0->>''value'') from questionnaire_questions))::text');
  expect := case when p in ('owner_A','member_A','owner_B','member_B') then 'allowed (own practice)' else 'none' end;
  insert into iso_results values (p, 'fn:submit_questionnaire (screen save)', 'execute', r, expect,
   case when (r like 'ok:%') = (expect <> 'none') then 'pass' else 'FAIL' end);
 end loop;
 -- qa_coder_queue: an unassigned coder must not receive practice A's queue items.
 foreach p in array personas loop
  r := pg_temp.iso_value(p, format('select coalesce((select count(*) from jsonb_array_elements(qa_coder_queue()) e where e->>''org_id'' = %L), 0)::text', a));
  expect := case when p in ('coder_assigned','admin') then 'allowed' else 'none' end;
  insert into iso_results values (p, 'fn:qa_coder_queue (practice A items)', 'execute', r, expect,
   case when expect = 'none' then case when r ~ '^ok:[1-9]' then 'FAIL' else 'pass' end else 'info' end);
 end loop;
 -- Backup layer (A8 / F#6): visitors hold no table privileges except status_incidents; trigger functions not executable.
 insert into iso_results select 'anon', 'grant:' || tablename, 'privilege', 'has grants', 'none', 'FAIL'
  from (select c.relname tablename, c.oid from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','v')) t
  where tablename <> 'status_incidents' and has_table_privilege('anon', t.oid, 'select,insert,update,delete');
 insert into iso_results select r2, 'grant:fn ' || fn, 'privilege', 'executable', 'none', 'FAIL'
  from unnest(array['support_touch_ticket()','validate_provider()','audit_chain_insert()']) fn, unnest(array['anon','authenticated']) r2
  where has_function_privilege(r2, 'public.' || fn, 'execute');
 insert into iso_results select r2, 'grant:fn baa_accept_v20261130', 'privilege', 'executable', 'none', 'FAIL'
  from unnest(array['anon','authenticated']) r2
  where has_function_privilege(r2, 'public.baa_accept_v20261130(uuid,uuid,text,text,text,text,text,text,text,inet,boolean)', 'execute');
 insert into iso_results select 'service_role', 'grant:fn baa_accept_v20261130', 'privilege', 'not executable', 'allowed', 'FAIL'
  where not has_function_privilege('service_role', 'public.baa_accept_v20261130(uuid,uuid,text,text,text,text,text,text,text,inet,boolean)', 'execute');
  -- 0184: payer type overrides require the owning practice owner or admin, never other staff/members.
 foreach p in array personas loop
  r := pg_temp.iso_value(p, format('select set_payer_type((select id from payers where org_id=%L limit 1), ''medicaid'')::text', a));
  expect := case when p in ('owner_A','admin') then 'allowed' else 'none' end;
  insert into iso_results values (p, 'fn:set_payer_type (practice A)', 'execute', r, expect,
   case when (r like 'ok:%') = (expect = 'allowed') then 'pass' else 'FAIL' end);
 end loop;
 insert into iso_results select 'anon', 'grant:fn set_payer_type', 'privilege', 'executable', 'none', 'FAIL'
  where has_function_privilege('anon', 'public.set_payer_type(uuid,text)', 'execute');
 -- 0183: detected_payers_summary is org-scoped (members of A or admin only); anon holds no grant on detected_payers_summary or is_test_tax_id.
 foreach p in array personas loop
  r := pg_temp.iso_value(p, format('select count(*)::text from detected_payers_summary(%L)', a));
  expect := case when p in ('owner_A','member_A','admin') then 'allowed' else 'none' end;
  insert into iso_results values (p, 'fn:detected_payers_summary (practice A)', 'execute', r, expect,
   case when expect = 'none' then case when r like 'error%' then 'pass' else 'FAIL' end else case when r like 'ok:%' then 'pass' else 'FAIL' end end);
 end loop;
 insert into iso_results select 'anon', 'grant:fn ' || fn, 'privilege', 'executable', 'none', 'FAIL'
  from unnest(array['detected_payers_summary(uuid)','is_test_tax_id(text)']) fn
  where has_function_privilege('anon', 'public.' || fn, 'execute');
end $$;

-- Plan probes: real Free practice A (is_test=false) must not reach Essentials/Complete data or functions.
insert into feature_flags(flag, enabled, rollout_percent) values ('free_report_trim', true, 100)
 on conflict (flag) do update set enabled = true, rollout_percent = 100;
select set_config('app.allow_plan', 'on', true);
update organizations set plan = 'free', is_test = false where id = (select id from iso_org where label = 'A');
select set_config('app.allow_plan', '', true);
do $$
declare p text; r text; path text; expect text; a uuid := (select id from iso_org where label='A');
begin
 foreach p in array array['owner_A','member_A','admin'] loop
  -- Full report rows and finding details are never readable by a Free practice (summary comes through report_for_viewer).
  r := pg_temp.iso_value(p, format('select count(*) from reports where org_id = %L', a));
  insert into iso_results values (p, 'plan:reports rows (Free practice)', 'select', r, case when p = 'admin' then 'allowed' else 'none' end,
   case when p = 'admin' then 'info' when r in ('ok:0', 'error 42501') or r like 'error%' then 'pass' else 'FAIL' end);
  r := pg_temp.iso_value(p, format('select count(*) from findings where org_id = %L', a));
  insert into iso_results values (p, 'plan:findings rows (Free practice)', 'select', r, case when p = 'admin' then 'allowed' else 'none' end,
   case when p = 'admin' then 'info' when r = 'ok:0' or r like 'error%' then 'pass' else 'FAIL' end);
  r := pg_temp.iso_value(p, format('select coalesce(report_for_viewer(run_id)->''payload''->>''plan_locked'', ''full'') from reports where org_id = %L and published_at is not null limit 1', a));
  insert into iso_results values (p, 'plan:report_for_viewer trimmed', 'execute', r, case when p = 'admin' then 'full' else 'trimmed' end,
   case when p = 'admin' then case when r <> 'ok:true' then 'pass' else 'FAIL' end else case when r = 'ok:true' or r = 'ok:null' or r like 'error%' then 'pass' else 'FAIL' end end);
  -- Database gate (plan_pre_request) for paid functions and tables.
  foreach path in array array['/rpc/appeal_start','/appeals','/rpc/report_appeal_list','/rpc/request_tier2','/rpc/start_reaudit',
                               '/rpc/scrub_worklist','/recovery_ledger','/monthly_metrics','/monitoring_alerts','/payer_contracts','/connections'] loop
   r := pg_temp.iso_probe(p, format('do $x$ begin perform set_config(''request.path'', %L, true); perform plan_pre_request(); end $x$', path));
   expect := case when p = 'admin' then 'allowed' else 'none' end;
   insert into iso_results values (p, 'plan:gate ' || path, 'request', r, expect,
    case when (r like 'error%') = (expect = 'none') then 'pass' else 'FAIL' end);
  end loop;
 end loop;
 -- Test Free practice A (is_test=true): full saved report & own appendix allowed; cross-org/anon/other paid gates remain denied.
 perform set_config('app.allow_plan', 'on', true);
 update organizations set plan = 'free', is_test = true where id = a;
 perform set_config('app.allow_plan', '', true);
 foreach p in array array['owner_A','member_A','owner_B','anon'] loop
  r := pg_temp.iso_value(p, format('select coalesce(report_for_viewer(%L)->''payload''->>''plan_locked'', ''full'')', (select id from iso_ids where k='run_pub')));
  expect := case when p in ('owner_A','member_A') then 'full' else 'none' end;
  insert into iso_results values (p, 'plan:report_for_viewer (Test Free)', 'execute', r, expect,
   case when expect = 'full' then case when r = 'ok:full' then 'pass' else 'FAIL' end else case when r like 'error%' or r = 'ok:null' then 'pass' else 'FAIL' end end);
  r := pg_temp.iso_probe(p, format('do $x$ begin perform set_config(''request.path'', ''/rpc/report_appeal_list'', true); perform set_config(''request.body'', %L, true); perform plan_pre_request(); end $x$', jsonb_build_object('p_run', (select id from iso_ids where k='run_pub'))::text));
  expect := case when p in ('owner_A','member_A') then 'allowed' else 'none' end;
  insert into iso_results values (p, 'plan:gate /rpc/report_appeal_list (Test Free)', 'request', r, expect,
   case when (r like 'error%') = (expect = 'none') then 'pass' else 'FAIL' end);
 end loop;
 r := pg_temp.iso_probe('owner_A', 'do $x$ begin perform set_config(''request.path'', ''/rpc/appeal_start'', true); perform plan_pre_request(); end $x$');
 insert into iso_results values ('owner_A', 'plan:gate /rpc/appeal_start (Test Free)', 'request', r, 'none',
  case when r like 'error%' then 'pass' else 'FAIL' end);
end $$;

-- CSV mode quotes fields containing commas/quotes (e.g. JSON results), so rows never break.
\pset format csv
select persona, object, action, result, expected, verdict from iso_results order by verdict <> 'FAIL', object, persona, action;
select 'SUMMARY', count(*) filter (where verdict='FAIL') fails, count(*) filter (where verdict='pass') passes,
       count(*) filter (where verdict like 'info%') info, count(*) filter (where verdict='SKIP') skipped from iso_results;
do $$ begin
 if exists (select 1 from iso_results where verdict = 'FAIL') then raise notice 'ISOLATION MATRIX FAILED'; else raise notice 'ISOLATION MATRIX PASSED'; end if;
end $$;
-- Approved v2 alert producers are service-only for every browser persona.
DO $$ DECLARE name text; fn regprocedure; r text; BEGIN
 FOREACH name IN ARRAY ARRAY['note_admin_alert_v2()','note_reference_alert_v2(text)',
  'admin_alert_v2_candidates(text,timestamptz)','admin_alert_v2_ready()',
  'publish_admin_alert_v2(text)','note_alert_queue_times()',
  'alert_weekday_seconds(timestamptz,timestamptz)'] LOOP
  fn := to_regprocedure('public.' || name);
  IF fn IS NULL THEN RAISE EXCEPTION 'ALERT_V2_FUNCTION_MISSING:%',name; END IF;
  FOREACH r IN ARRAY ARRAY['anon','authenticated','sandbox_exec'] LOOP
   IF has_function_privilege(r,fn,'EXECUTE') THEN RAISE EXCEPTION 'ALERT_V2_BROWSER_EXECUTE:%:%',name,r; END IF;
  END LOOP;
  IF NOT has_function_privilege('service_role',fn,'EXECUTE') THEN RAISE EXCEPTION 'ALERT_V2_SERVICE_EXECUTE_MISSING:%',name; END IF;
 END LOOP;
 IF pg_temp.iso_value('owner_A','select public.admin_alerts()::text') IS DISTINCT FROM 'ok:[]'
  THEN RAISE EXCEPTION 'PRACTICE_ADMIN_ALERT_FEED_NOT_EMPTY'; END IF;
END $$;

-- 0186: browser RPCs are auth-only, private helpers/roster acceptance service-only.
DO $acl0186$ DECLARE f text; r text; BEGIN
 FOREACH f IN ARRAY ARRAY['changes_0186_enabled(uuid)','adjustments_log_enabled(uuid)',
 'denial_set_evidence_0186(uuid,date,date,boolean,boolean)','appeal_review_0186(uuid)',
 'appeal_letters_0186(uuid,integer,integer)','appeal_letter_source_0186(uuid)',
 'appeal_workbench_0186(uuid)','adjustment_log_page_0186(uuid,integer,integer,date,uuid,uuid,text,boolean)',
 'adjustment_mark_reversal_0186(uuid,integer,text,boolean,text)','admin_set_payer_deadlines_0186(uuid,integer,integer)'] LOOP
  IF has_function_privilege('anon','public.'||f,'EXECUTE') OR has_function_privilege('service_role','public.'||f,'EXECUTE')
    OR NOT has_function_privilege('authenticated','public.'||f,'EXECUTE') THEN RAISE EXCEPTION '0186_CLIENT_ACL:%',f; END IF;
 END LOOP;
 FOREACH f IN ARRAY ARRAY['_changes_0186_enabled(uuid)','_adjustments_log_enabled(uuid)',
 '_payer_deadline_0186(uuid,text,date)','_adjustment_rows_0186(uuid,uuid,integer)','_baa_roster_valid_0186(jsonb)',
 'baa_accept_roster_0186(uuid,uuid,text,text,text,text,text,text,text,inet,boolean,jsonb)'] LOOP
  FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
   IF has_function_privilege(r,'public.'||f,'EXECUTE') THEN RAISE EXCEPTION '0186_PRIVATE_ACL:%:%',r,f; END IF;
  END LOOP;
 END LOOP;
 IF has_table_privilege('authenticated','public.adjustment_line_reviews','INSERT,UPDATE,DELETE')
   OR has_table_privilege('anon','public.adjustment_line_reviews','SELECT,INSERT,UPDATE,DELETE')
   OR NOT (SELECT relrowsecurity AND relforcerowsecurity FROM pg_class WHERE oid='public.adjustment_line_reviews'::regclass)
 THEN RAISE EXCEPTION '0186_REVIEW_TABLE_BOUNDARY'; END IF;
END $acl0186$;
DO $cross0186$ DECLARE p text; f text; result text; a uuid := (SELECT id FROM iso_org WHERE label='A'); BEGIN
 FOREACH p IN ARRAY ARRAY['owner_B','member_B','sales','coder_unassigned','anon'] LOOP
  FOREACH f IN ARRAY ARRAY['changes_0186_enabled','adjustments_log_enabled','appeal_letters_0186','appeal_workbench_0186','adjustment_log_page_0186'] LOOP
   result := pg_temp.iso_value(p,format('SELECT public.%I(%L::uuid)::text',f,a));
   IF result NOT LIKE 'ERR:%%' THEN RAISE EXCEPTION '0186_UNAUTHORIZED_RPC:%:%',p,f; END IF;
  END LOOP;
 END LOOP;
END $cross0186$;

-- 0192: skipping the Providers step is browser-only; adding providers from claim files is worker-only.
DO $acl0192$ BEGIN
 IF to_regprocedure('public.add_providers_from_claims(uuid,jsonb,text)') IS NULL THEN
  RAISE NOTICE '0192_NOT_INSTALLED: provider onboarding ACL not checked'; RETURN;
 END IF;
 IF has_function_privilege('anon','public.defer_providers_step()','EXECUTE') OR has_function_privilege('service_role','public.defer_providers_step()','EXECUTE')
   OR NOT has_function_privilege('authenticated','public.defer_providers_step()','EXECUTE') THEN RAISE EXCEPTION '0192_CLIENT_ACL'; END IF;
 IF has_function_privilege('anon','public.add_providers_from_claims(uuid,jsonb,text)','EXECUTE')
   OR has_function_privilege('authenticated','public.add_providers_from_claims(uuid,jsonb,text)','EXECUTE')
   OR NOT has_function_privilege('service_role','public.add_providers_from_claims(uuid,jsonb,text)','EXECUTE') THEN RAISE EXCEPTION '0192_WORKER_ACL'; END IF;
 IF has_function_privilege('anon','public.onboarding_status()','EXECUTE') THEN RAISE EXCEPTION '0192_STATUS_ACL'; END IF;
END $acl0192$;

-- 0205/0206: Stripe billing tables are server-written; staff and the owner read only what the screens need.
DO $billing$ DECLARE t text; f text; r text; BEGIN
 IF to_regclass('public.billing_plans') IS NULL THEN
  RAISE NOTICE '0205_NOT_INSTALLED: billing ACL not checked'; RETURN;
 END IF;
 FOREACH t IN ARRAY ARRAY['billing_plans','billing_customers','org_subscriptions','billing_events','billing_claim_usage'] LOOP
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = ('public.'||t)::regclass) THEN RAISE EXCEPTION 'BILLING_RLS_REQUIRED %', t; END IF;
  FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
   IF has_table_privilege(r, 'public.'||t, 'INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'BILLING_DIRECT_WRITE % %', r, t; END IF;
  END LOOP;
  IF has_table_privilege('anon', 'public.'||t, 'SELECT') THEN RAISE EXCEPTION 'BILLING_ANON_READ %', t; END IF;
 END LOOP;
 IF has_table_privilege('authenticated','public.billing_claim_usage','SELECT') THEN RAISE EXCEPTION 'BILLING_USAGE_ROWS_BROWSER_READ'; END IF;
 -- Server-only functions: never executable by anon or the browser role.
 FOREACH f IN ARRAY ARRAY['public.billing_apply_event(jsonb)','public.billing_link_customer(uuid,text)','public.billing_record_run_usage(uuid)',
   'public.billing_enforce_grace()','public.billing_sync_org_plan(uuid)','public.billing_period_start(uuid,timestamptz)'] LOOP
  IF has_function_privilege('anon', f, 'EXECUTE') OR has_function_privilege('authenticated', f, 'EXECUTE') THEN RAISE EXCEPTION 'BILLING_SERVER_FN_EXECUTABLE %', f; END IF;
  IF NOT has_function_privilege('service_role', f, 'EXECUTE') THEN RAISE EXCEPTION 'BILLING_SERVER_FN_NOT_SERVICE %', f; END IF;
 END LOOP;
 -- Browser-callable: public catalogue for everyone; owner/staff screens and the staff save.
 IF NOT has_function_privilege('anon', 'public.billing_plans_public()', 'EXECUTE') THEN RAISE EXCEPTION 'BILLING_PUBLIC_PLANS_ACL'; END IF;
 FOREACH f IN ARRAY ARRAY['public.billing_status(uuid)','public.billing_set_email(uuid,text)','public.admin_save_billing_plans(jsonb,text)'] LOOP
  IF has_function_privilege('anon', f, 'EXECUTE') THEN RAISE EXCEPTION 'BILLING_ANON_FN %', f; END IF;
  IF NOT has_function_privilege('authenticated', f, 'EXECUTE') THEN RAISE EXCEPTION 'BILLING_AUTH_FN_MISSING %', f; END IF;
 END LOOP;
END $billing$;

-- 0208: the Tier 2 backup holds PHI-bearing evidence (service role only); new Tier 2 helpers are not callable by browser roles.
DO $tier2_0208$ DECLARE f text; BEGIN
 IF to_regclass('public.tier2_0208_backup') IS NULL THEN
  RAISE NOTICE '0208_NOT_INSTALLED: tier2 backup and helper ACL not checked'; RETURN;
 END IF;
 IF has_table_privilege('anon','public.tier2_0208_backup','SELECT') OR has_table_privilege('authenticated','public.tier2_0208_backup','SELECT') THEN RAISE EXCEPTION 'TIER2_BACKUP_BROWSER_READ'; END IF;
 IF has_table_privilege('anon','public.tier2_0208_backup','INSERT') OR has_table_privilege('authenticated','public.tier2_0208_backup','INSERT') THEN RAISE EXCEPTION 'TIER2_BACKUP_BROWSER_WRITE'; END IF;
 FOREACH f IN ARRAY ARRAY['public.tier2_cpt_family(text)','public.fix_for(text,text,text)','public.tier2_price(uuid,uuid,text,text,text)',
   'public.tier2_classify(text,uuid,uuid,text,text,text,text,numeric,numeric,numeric,boolean)','public.tier2_score_run(uuid)'] LOOP
  IF has_function_privilege('anon', f, 'EXECUTE') OR has_function_privilege('authenticated', f, 'EXECUTE') THEN RAISE EXCEPTION 'TIER2_0208_FUNCTION_ACL %', f; END IF;
 END LOOP;
END $tier2_0208$;

rollback;
