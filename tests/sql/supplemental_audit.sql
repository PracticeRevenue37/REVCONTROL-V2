-- Standalone disposable PostgreSQL only. Synthetic fixture schema; everything rolled back.
\set ON_ERROR_STOP 1
BEGIN;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role; END IF;
END $$;
CREATE SCHEMA auth;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql AS $$ SELECT coalesce(current_setting('test.role',true),'service_role') $$;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '00000000-0000-0000-0000-000000000001'::uuid $$;
CREATE TABLE organizations(id uuid PRIMARY KEY,is_test boolean,lead_status text);
CREATE TABLE files(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),org_id uuid,created_at timestamptz DEFAULT '2026-11-20',status text,detected_type text,uploaded_by uuid,storage_path text,original_name text,size_bytes bigint,batch_id uuid);
CREATE TABLE claims(id uuid PRIMARY KEY,org_id uuid,dos date);
CREATE TABLE claim_lines(id uuid PRIMARY KEY,claim_id uuid);
CREATE TABLE remits(claim_line_id uuid,org_id uuid,adjustments jsonb,adjustment_amount numeric);
CREATE TABLE audit_runs(id uuid PRIMARY KEY,org_id uuid,finished_at timestamptz,period_start date,period_end date);
CREATE TABLE feature_flags(flag text PRIMARY KEY,enabled boolean,rollout_percent int,organization_allow_list uuid[]);
CREATE TABLE audit_log(actor_id uuid,org_id uuid,action text,entity text,entity_id uuid);
CREATE TABLE upload_batches(id uuid,org_id uuid,closes_at timestamptz,registered_files int,planned_files int,registered_bytes bigint,planned_bytes bigint);
CREATE TABLE staff_roster(org_id uuid);
CREATE FUNCTION public.my_org_id() RETURNS uuid LANGUAGE sql AS $$ SELECT coalesce(nullif(current_setting('test.org',true),''),'00000000-0000-0000-0000-000000000001')::uuid $$;
CREATE FUNCTION public.security_session_valid() RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
CREATE FUNCTION public.is_member(o uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT o=public.my_org_id() $$;
CREATE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
CREATE FUNCTION public.is_practice_user(o uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT public.is_member(o) $$;
CREATE FUNCTION public.has_signed_baa() RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
CREATE FUNCTION public.uploads_open() RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
CREATE FUNCTION public.upload_limits(o uuid) RETURNS TABLE(used_today int,reserved int,max_daily_files int) LANGUAGE sql AS $$ SELECT 0,0,100 $$;
\ir ../../docs/ITEM3_SUPPLEMENTAL_AUDIT_PROPOSED.sql
INSERT INTO organizations VALUES('00000000-0000-0000-0000-000000000001',true,'baa_signed'),('00000000-0000-0000-0000-000000000002',false,'baa_signed');
INSERT INTO files(id,org_id,status,detected_type) VALUES(md5('reject-file')::uuid,public.my_org_id(),'parsed','rejection_report'),(md5('patient-file')::uuid,public.my_org_id(),'parsed','patient_ar');
INSERT INTO audit_runs VALUES(md5('run')::uuid,public.my_org_id(),'2026-11-30','2026-11-01','2026-11-30'),(md5('real-run')::uuid,'00000000-0000-0000-0000-000000000002','2026-11-30','2026-11-01','2026-11-30');
INSERT INTO claims SELECT md5('claim'||n)::uuid,public.my_org_id(),'2026-11-20' FROM generate_series(1,6)n;
INSERT INTO rejection_events(org_id,source_file_id,source_row,claim_id,claim_key_hash,scope,status,rejection_code,reason_category,rejected_at,resubmitted_at)
SELECT public.my_org_id(),md5('reject-file')::uuid,n,md5('claim'||n)::uuid,repeat(n::text,64),'claim',CASE WHEN n<=2 THEN 'fixed' ELSE 'open' END,'A7:21','Missing or invalid claim information',
 CASE WHEN n IN(1,4) THEN '2026-11-28'::timestamptz ELSE '2026-11-27'::timestamptz END,CASE WHEN n<=2 THEN '2026-11-30'::timestamptz ELSE NULL END
FROM generate_series(1,4)n;
INSERT INTO rejection_events(org_id,source_file_id,source_row,claim_key_hash,scope,status,rejection_code,reason_category,submitted_at)
VALUES(public.my_org_id(),md5('reject-file')::uuid,5,repeat('9',64),'transaction','rejected','IK5-R','Transaction syntax or implementation error','2026-11-27');
INSERT INTO patient_ar_snapshots(org_id,source_file_id,as_of,patient_hash,bucket,balance)
SELECT public.my_org_id(),md5('patient-file')::uuid,'2026-11-30',repeat('a',64),bucket,balance FROM (VALUES('0-30',100),('31-60',200),('61-90',100),('91-120',100),('120+',100))v(bucket,balance);
INSERT INTO patient_ar_snapshots(org_id,source_file_id,as_of,patient_hash,bucket,balance) VALUES(public.my_org_id(),md5('patient-file')::uuid,'2026-11-30',repeat('b',64),'0-30',400);
DO $$ DECLARE p jsonb; checks int:=0; BEGIN
 p:=public.build_supplemental_audit(md5('run')::uuid);
 IF (p#>>'{rejections,rejection_rate_pct}')::numeric<>66.67 THEN RAISE EXCEPTION 'REJECTION_RATE'; END IF; checks:=checks+1;
 IF (p#>>'{rejections,average_days_to_fix}')::numeric<>2.5 THEN RAISE EXCEPTION 'AVERAGE_FIX_DAYS'; END IF; checks:=checks+1;
 IF (p#>>'{rejections,open_over_48h}')::int<>1 THEN RAISE EXCEPTION 'OPEN_48H_BOUNDARY'; END IF; checks:=checks+1;
 IF (p#>>'{rejections,fixed_over_48h}')::int<>1 THEN RAISE EXCEPTION 'FIXED_48H_BOUNDARY'; END IF; checks:=checks+1;
 IF (p#>>'{rejections,rejected_transactions}')::int<>1 OR (p#>>'{rejections,rejected_claims}')::int<>4 THEN RAISE EXCEPTION '999_EXCLUDED_FROM_CLAIMS'; END IF; checks:=checks+1;
 IF (p#>>'{patient_ar,total}')::numeric<>1000 THEN RAISE EXCEPTION 'PATIENT_TOTAL'; END IF; checks:=checks+1;
 IF (p#>>'{patient_ar,over_90_pct}')::numeric<>20 THEN RAISE EXCEPTION 'PATIENT_OVER90'; END IF; checks:=checks+1;
 IF (p#>>'{patient_ar,over_120_pct}')::numeric<>10 THEN RAISE EXCEPTION 'PATIENT_OVER120'; END IF; checks:=checks+1;
 IF (p#>>'{patient_ar,top_balances,0,balance}')::numeric<>600 THEN RAISE EXCEPTION 'TOP_BALANCE'; END IF; checks:=checks+1;
 IF p::text ~ 'patient_hash|claim_key_hash|claim_id|source_file_id' THEN RAISE EXCEPTION 'IDENTITIES_IN_REPORT'; END IF; checks:=checks+1;
 IF public.supplemental_audit_enabled('00000000-0000-0000-0000-000000000002') OR public.build_supplemental_audit(md5('real-run')::uuid) IS NOT NULL THEN RAISE EXCEPTION 'REAL_PRACTICE_ENABLED'; END IF; checks:=checks+1;
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(public.upload_checklist())i WHERE i->>'key'='rejections' AND i->>'required'='false') THEN RAISE EXCEPTION 'REJECTIONS_NOT_OPTIONAL'; END IF; checks:=checks+1;
 UPDATE public.feature_flags SET enabled=false WHERE flag='supplemental_audit';
 IF public.supplemental_audit_enabled(public.my_org_id()) THEN RAISE EXCEPTION 'MASTER_SWITCH'; END IF; checks:=checks+1;
 UPDATE public.feature_flags SET enabled=true WHERE flag='supplemental_audit';
 PERFORM set_config('test.role','authenticated',true);
 BEGIN PERFORM public.build_supplemental_audit(md5('run')::uuid); RAISE EXCEPTION 'BROWSER_SNAPSHOT_ALLOWED'; EXCEPTION WHEN insufficient_privilege THEN NULL; END; checks:=checks+1;
 PERFORM set_config('test.role','service_role',true);
 IF has_table_privilege('authenticated','public.rejection_events','SELECT') OR has_table_privilege('authenticated','public.patient_ar_snapshots','SELECT') OR has_function_privilege('anon','public.supplemental_audit_enabled(uuid)','EXECUTE') THEN RAISE EXCEPTION 'UNSAFE_GRANTS'; END IF; checks:=checks+1;
 RAISE NOTICE 'SUPPLEMENTAL SQL TESTS PASSED: % checks',checks;
END $$;
ROLLBACK;