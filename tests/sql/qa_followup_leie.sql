-- Disposable CI only, after explicitly applying docs/QA_FOLLOWUP_PROPOSED.sql there.
-- Never run on the shared backend. Every fixture/role override is rolled back.
BEGIN;
DO $$ BEGIN
 IF current_setting('revlens.disposable',true) IS DISTINCT FROM 'true' THEN
   RAISE EXCEPTION 'DISPOSABLE_TARGET_REQUIRED';
 END IF;
END $$;
-- These stub guards affect this disposable transaction only.
CREATE OR REPLACE FUNCTION public.require_admin() RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF current_setting('qa.test_admin',true) IS DISTINCT FROM 'yes' THEN RAISE EXCEPTION 'ADMIN_REQUIRED'; END IF; END $$;
CREATE OR REPLACE FUNCTION public.security_require_step_up() RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF current_setting('qa.test_stepup',true) IS DISTINCT FROM 'yes' THEN RAISE EXCEPTION 'STEP_UP_REQUIRED'; END IF; END $$;
DO $$
DECLARE v_run uuid; result integer; old_hash text; n integer;
BEGIN
 DELETE FROM ref_reload_runs WHERE dataset='leie';
 DELETE FROM ref_leie WHERE true;
 DELETE FROM ref_leie_staging WHERE true;
 INSERT INTO ref_leie(last_name,first_name,version) SELECT 'Synthetic'||g,'Control','QA-ACTIVE' FROM generate_series(1,100) g;
 old_hash:=leie_list_fingerprint();
 INSERT INTO ref_reload_runs(dataset,status,version,source_total,processed_rows) VALUES('leie','running','QA-STAGED',90,90) RETURNING id INTO v_run;
 INSERT INTO ref_leie_staging(last_name,first_name,version) SELECT 'Synthetic'||g,'Control','QA-STAGED#0' FROM generate_series(1,90) g;
 result:=leie_activate('QA-STAGED',90);
 IF result<>90 THEN RAISE EXCEPTION 'EXACT_90_PERCENT_NOT_ACCEPTED'; END IF;
 -- Rebuild100 active; use89 unique,90 raw rows to test deduplicated count.
 DELETE FROM ref_reload_runs WHERE id=v_run;
 DELETE FROM ref_leie WHERE true;
 INSERT INTO ref_leie(last_name,first_name,version) SELECT 'Synthetic'||g,'Control','QA-ACTIVE' FROM generate_series(1,100) g;
 old_hash:=leie_list_fingerprint();
 INSERT INTO ref_reload_runs(dataset,status,version,source_total,processed_rows) VALUES('leie','running','QA-STAGED',90,90) RETURNING id INTO v_run;
 INSERT INTO ref_leie_staging(last_name,first_name,version) SELECT 'Synthetic'||g,'Control','QA-STAGED#0' FROM generate_series(1,89) g;
 INSERT INTO ref_leie_staging(last_name,first_name,version) VALUES('Synthetic1','Control','QA-STAGED#0');
 result:=leie_activate('QA-STAGED',90);
 IF result IS NOT NULL OR leie_list_fingerprint()<>old_hash THEN RAISE EXCEPTION 'SMALL_LIST_CHANGED_ACTIVE'; END IF;
 IF NOT EXISTS(SELECT 1 FROM ref_reload_runs WHERE id=v_run AND error_code='LEIE_LIST_TOO_SMALL' AND status='running') THEN RAISE EXCEPTION 'HELD_CODE_MISSING'; END IF;
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(admin_alerts_for_job()) a WHERE a->>'kind'='leie_list_too_small') THEN RAISE EXCEPTION 'SMALL_LIST_ALERT_MISSING'; END IF;
 IF (SELECT count(*) FROM ref_leie_staging WHERE version='QA-STAGED#0')<>90 THEN RAISE EXCEPTION 'STAGING_REMOVED'; END IF;
 -- Approval must reject non-admin and stale/missing step-up.
 BEGIN PERFORM admin_approve_leie_activation(v_run,'Synthetic reason'); RAISE EXCEPTION 'UNAUTHORIZED_APPROVAL_ACCEPTED';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'ADMIN_REQUIRED' THEN RAISE; END IF; END;
 PERFORM set_config('qa.test_admin','yes',true);
 BEGIN PERFORM admin_approve_leie_activation(v_run,'Synthetic reason'); RAISE EXCEPTION 'NO_STEPUP_ACCEPTED';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'STEP_UP_REQUIRED' THEN RAISE; END IF; END;
 PERFORM set_config('qa.test_stepup','yes',true);
 PERFORM set_config('request.jwt.claims','{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}',true);
 BEGIN PERFORM admin_approve_leie_activation(v_run,' '); RAISE EXCEPTION 'EMPTY_REASON_ACCEPTED';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'LEIE_REASON_REQUIRED' THEN RAISE; END IF; END;
 PERFORM admin_approve_leie_activation(v_run,'Synthetic list verified');
 UPDATE leie_activation_approvals SET expires_at=now()-interval '1 second' WHERE run_id=v_run;
 IF leie_activate('QA-STAGED',90) IS NOT NULL THEN RAISE EXCEPTION 'EXPIRED_APPROVAL_ACCEPTED'; END IF;
 PERFORM admin_approve_leie_activation(v_run,'Synthetic list verified');
 UPDATE ref_leie_staging SET state='ZZ' WHERE last_name='Synthetic2';
 IF leie_activate('QA-STAGED',90) IS NOT NULL THEN RAISE EXCEPTION 'CHANGED_STAGE_APPROVAL_ACCEPTED'; END IF;
 PERFORM admin_approve_leie_activation(v_run,'Synthetic changed list verified');
 UPDATE ref_leie SET state='ZZ' WHERE last_name='Synthetic3';
 IF leie_activate('QA-STAGED',90) IS NOT NULL THEN RAISE EXCEPTION 'CHANGED_ACTIVE_APPROVAL_ACCEPTED'; END IF;
 PERFORM admin_approve_leie_activation(v_run,'Synthetic final list verified');
 result:=leie_activate('QA-STAGED',90);
 IF result<>89 THEN RAISE EXCEPTION 'APPROVED_UNIQUE_COUNT_WRONG'; END IF;
 IF NOT EXISTS(SELECT 1 FROM audit_log WHERE action='leie_small_list_approved' AND entity_id=v_run) THEN RAISE EXCEPTION 'APPROVAL_AUDIT_MISSING'; END IF;
END $$;
ROLLBACK;
SELECT 'QA_FOLLOWUP_LEIE_OK' AS result;
