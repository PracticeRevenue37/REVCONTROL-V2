-- Synthetic disposable PostgreSQL only, after 0194/0195; no hosted tests.
\set ON_ERROR_STOP 1
BEGIN;
DO $test$
DECLARE o uuid:=gen_random_uuid(); run uuid:=gen_random_uuid(); rep uuid:=gen_random_uuid();
BEGIN
 INSERT INTO organizations(id,name,is_test,is_internal) VALUES(o,'Synthetic real practice',false,false);
 IF NOT _changes_0186_enabled(o) OR NOT _supplemental_enabled(o) THEN RAISE EXCEPTION 'REAL_PRACTICE_GATES_CLOSED'; END IF;
 UPDATE feature_flags SET enabled=false WHERE flag IN ('changes_0186','supplemental_audit');
 IF _changes_0186_enabled(o) OR _supplemental_enabled(o) THEN RAISE EXCEPTION 'OFF_SWITCH_IGNORED'; END IF;
 UPDATE feature_flags SET enabled=true WHERE flag IN ('changes_0186','supplemental_audit');
 IF _changes_0186_enabled(gen_random_uuid()) OR _supplemental_enabled(gen_random_uuid()) THEN RAISE EXCEPTION 'UNKNOWN_ORG_ALLOWED'; END IF;
 INSERT INTO audit_runs(id,org_id,status,period_start,period_end) VALUES(run,o,'complete','2026-01-01','2026-12-31');
 INSERT INTO reports(id,org_id,run_id,payload,published_at,version) VALUES(rep,o,run,'{}',now(),1);
 IF NOT (SELECT payload ? 'data_reviewed' AND payload ? 'overview_v1' FROM reports WHERE id=rep) THEN RAISE EXCEPTION 'REAL_REPORT_NOT_ENRICHED'; END IF;
 PERFORM set_config('test.member','false',true); PERFORM set_config('test.admin','false',true);
 BEGIN PERFORM report_metric_claims_page(rep,'total_ar'); RAISE EXCEPTION 'TENANT_LEAK'; EXCEPTION WHEN SQLSTATE '42501' THEN NULL; END;
 PERFORM set_config('test.member','true',true);
 PERFORM set_config('test.trim','true',true);
 BEGIN PERFORM report_metric_claims_page(rep,'total_ar'); RAISE EXCEPTION 'FREE_TRIM_BYPASSED'; EXCEPTION WHEN SQLSTATE '42501' THEN NULL; END;
 PERFORM set_config('test.trim','false',true); PERFORM report_metric_claims_page(rep,'total_ar');
 UPDATE feature_flags SET enabled=false WHERE flag='report_overview_v1';
 BEGIN PERFORM report_metric_claims_page(rep,'total_ar'); RAISE EXCEPTION 'OVERVIEW_OFF_BYPASSED'; EXCEPTION WHEN SQLSTATE '42501' THEN NULL; END;
 IF (SELECT value FROM engine_settings WHERE key='uploads.accept_real') IS DISTINCT FROM 'false'::jsonb THEN RAISE EXCEPTION 'UPLOADS_CHANGED'; END IF;
 IF NOT (SELECT enabled FROM feature_flags WHERE flag='free_report_trim') THEN RAISE EXCEPTION 'FREE_FLAG_CHANGED'; END IF;
 RAISE NOTICE 'REAL FEATURES: gates, flag-off, snapshot, overview, tenant refusal, free-trim refusal and uploads preserved PASSED';
END $test$;
ROLLBACK;
