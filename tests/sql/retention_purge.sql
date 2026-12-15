-- Synthetic disposable PostgreSQL only; run after 0194/0195. Never run on a hosted database.
\set ON_ERROR_STOP 1
BEGIN;
DO $test$
DECLARE o uuid:=gen_random_uuid(); other uuid:=gen_random_uuid(); f uuid:=gen_random_uuid();
 r uuid:=gen_random_uuid(); rep uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); l uuid:=gen_random_uuid();
 finding uuid:=gen_random_uuid(); ledger uuid:=gen_random_uuid(); req uuid:=gen_random_uuid(); actor uuid:=gen_random_uuid(); purge uuid; v jsonb; a_count bigint;
BEGIN
 INSERT INTO organizations(id,name,is_test,is_internal,is_client) VALUES(o,'Synthetic retention prospect',false,false,false),(other,'Synthetic other practice',false,false,false);
 INSERT INTO files(id,org_id,storage_path,created_at,status) VALUES(f,o,o::text||'/raw837',now()-interval '100 days','parsed');
 INSERT INTO storage.objects(bucket_id,name) VALUES('uploads',o::text||'/raw837'),('uploads',o::text||'/orphan'),('uploads',o::text||'/legal-baa'),('uploads',other::text||'/untouched');
 INSERT INTO audit_runs(id,org_id,status) VALUES(r,o,'complete');
 INSERT INTO contract_line_calculations(id,org_id,run_id,line_id,variance) VALUES(gen_random_uuid(),o,r,l,12);
 INSERT INTO reports(id,org_id,run_id,payload,published_at,version) VALUES(rep,o,r,'{"headline":{"total_usd":123.45},"overview_v1":{"total_ar":50}}',now()-interval '100 days',1);
 INSERT INTO baa_agreements(id,org_id,pdf_path) VALUES(gen_random_uuid(),o,o::text||'/legal-baa');
 INSERT INTO staff_roster(id,org_id,first_name,source_file_id) VALUES(gen_random_uuid(),o,'Synthetic staff',f);
 INSERT INTO claims(id,org_id,source_file_id) VALUES(c,o,f);
 INSERT INTO claim_lines(id,org_id,claim_id) VALUES(l,o,c);
 INSERT INTO findings(id,org_id,run_id,engine,category,claim_line_id,dollar_impact,title,evidence) VALUES(finding,o,r,'denials','recoverable',l,123.45,'Synthetic finding','{"line_ids":["private"],"amount":123.45}');
 INSERT INTO recovery_ledger(id,org_id,run_id,finding_id,claim_line_id,source_key,engine,category,title,status,identified_amount,target_amount,baseline_paid,recovered_amount,evidence)
 VALUES(ledger,o,r,finding,l,'clinical-key','denials','recoverable','Synthetic recovery','won_awaiting_payment',123.45,100,0,0,'{"won_amount":100,"claim_number":"private"}');
 INSERT INTO recovery_events(id,org_id,ledger_id,amount) VALUES(1,o,ledger,100);
 INSERT INTO claim_versions(id,org_id,claim_id,source_file_id) VALUES(gen_random_uuid(),o,c,f);
 INSERT INTO auth.users(id,email) VALUES(actor,'synthetic-admin@ci-test.invalid');
 INSERT INTO profiles(id,org_id,role) VALUES(actor,other,'admin');
 INSERT INTO deletion_requests(id,org_id,status,approved_by) VALUES(req,o,'approved',actor);
 SELECT payload INTO v FROM reports WHERE id=rep; SELECT count(*) INTO a_count FROM audit_log;
 BEGIN PERFORM purge_practice_data(o,'deletion_request',req); RAISE EXCEPTION 'TEST_DISABLED_FAILED'; EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'RETENTION_DISABLED' THEN RAISE; END IF; END;
 IF NOT EXISTS(SELECT 1 FROM files WHERE id=f) THEN RAISE EXCEPTION 'OFF_DELETED_DATA'; END IF;
 UPDATE engine_settings SET value='true' WHERE key='retention.purge_enabled';
 BEGIN PERFORM purge_practice_data(other,'deletion_request',req); RAISE EXCEPTION 'TEST_APPROVAL_FAILED'; EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'RETENTION_APPROVAL_REQUIRED' THEN RAISE; END IF; END;
 UPDATE reports SET payload=payload||'{"appendix_snapshot":{"denials":[{"claim_number":"masked","dos":"2026-01-01"}]}}' WHERE id=rep;
 BEGIN PERFORM purge_practice_data(o,'deletion_request',req); RAISE EXCEPTION 'TEST_DETAIL_FAILED'; EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'RETENTION_SAVED_DETAIL_HOLD' THEN RAISE; END IF; END;
 UPDATE reports SET payload=v WHERE id=rep;
 purge:=purge_practice_data(o,'deletion_request',req);
 IF EXISTS(SELECT 1 FROM files WHERE org_id=o) OR EXISTS(SELECT 1 FROM claims WHERE org_id=o) OR EXISTS(SELECT 1 FROM claim_versions WHERE org_id=o) OR EXISTS(SELECT 1 FROM contract_line_calculations WHERE org_id=o) THEN RAISE EXCEPTION 'RAW_DATA_REMAINS'; END IF;
 IF (SELECT payload FROM reports WHERE id=rep) IS DISTINCT FROM v THEN RAISE EXCEPTION 'REPORT_CHANGED'; END IF;
 IF NOT EXISTS(SELECT 1 FROM findings WHERE id=finding AND dollar_impact=123.45 AND claim_line_id IS NULL AND NOT evidence ? 'line_ids') THEN RAISE EXCEPTION 'FINDING_CHANGED'; END IF;
 IF NOT EXISTS(SELECT 1 FROM recovery_ledger WHERE id=ledger AND target_amount=100 AND evidence->>'won_amount'='100' AND claim_line_id IS NULL AND NOT evidence ? 'claim_number') THEN RAISE EXCEPTION 'MONEY_CHANGED'; END IF;
 IF (SELECT count(*) FROM recovery_events WHERE org_id=o)<>1 OR (SELECT count(*) FROM staff_roster WHERE org_id=o)<>1 OR (SELECT count(*) FROM baa_agreements WHERE org_id=o)<>1 THEN RAISE EXCEPTION 'KEPT_DATA_LOST'; END IF;
 IF (SELECT pending_paths FROM retention_purges WHERE id=purge) @> ARRAY[o::text||'/legal-baa'] THEN RAISE EXCEPTION 'BAA_IN_MANIFEST'; END IF;
 IF cardinality((SELECT pending_paths FROM retention_purges WHERE id=purge))<>2 THEN RAISE EXCEPTION 'ORPHAN_NOT_CAPTURED'; END IF;
 IF retention_finish_batch(purge,'{}',true)<>'pending' OR (SELECT status FROM deletion_requests WHERE id=req)<>'approved' THEN RAISE EXCEPTION 'UNCERTAIN_STORAGE_COMPLETED'; END IF;
 IF purge_practice_data(o,'retention')<>purge THEN RAISE EXCEPTION 'PENDING_STORAGE_NOT_RESUMED'; END IF;
 IF purge_practice_data(o,'deletion_request',req)<>purge THEN RAISE EXCEPTION 'DUPLICATE_PURGE'; END IF;
 IF retention_finish_batch(purge,(SELECT pending_paths FROM retention_purges WHERE id=purge))<>'completed' THEN RAISE EXCEPTION 'NOT_COMPLETED'; END IF;
 IF (SELECT status FROM deletion_requests WHERE id=req)<>'completed' THEN RAISE EXCEPTION 'REQUEST_NOT_COMPLETED'; END IF;
 IF retention_finish_batch(purge,'{}')<>'completed' THEN RAISE EXCEPTION 'RETRY_NOT_IDEMPOTENT'; END IF;
 IF (SELECT count(*) FROM audit_log)<=a_count THEN RAISE EXCEPTION 'NOT_LOGGED'; END IF;
 BEGIN DELETE FROM audit_log WHERE org_id=o; RAISE EXCEPTION 'LOG_MUTABLE'; EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'append only' THEN RAISE; END IF; END;
 UPDATE organizations SET is_internal=true WHERE id=other;
 BEGIN PERFORM purge_practice_data(other,'retention'); RAISE EXCEPTION 'INTERNAL_NOT_REFUSED'; EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'RETENTION_INTERNAL_REFUSED' THEN RAISE; END IF; END;
 UPDATE organizations SET is_internal=false,is_test=true WHERE id=other;
 BEGIN PERFORM purge_practice_data(other,'retention'); RAISE EXCEPTION 'TEST_NOT_REFUSED'; EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'RETENTION_NOT_DUE' THEN RAISE; END IF; END;
 UPDATE organizations SET is_test=false,is_client=true WHERE id=other;
 BEGIN PERFORM purge_practice_data(other,'retention'); RAISE EXCEPTION 'CLIENT_NOT_REFUSED'; EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'RETENTION_NOT_DUE' THEN RAISE; END IF; END;
 RAISE NOTICE 'RETENTION: disabled, approval, detailed-report hold, raw deletion, report/money/BAA/staff preservation, orphan manifest, storage retry, idempotence and logging PASSED';
END $test$;
ROLLBACK;

BEGIN;
DO $$DECLARE o uuid:='cccccccc-cccc-4ccc-8ccc-cccccccccccc'; r uuid:='dddddddd-dddd-4ddd-8ddd-dddddddddddd'; failed boolean:=false;
BEGIN
 PERFORM set_config('request.jwt.claim.role','service_role',true);
 INSERT INTO organizations(id,name,is_internal,is_test,is_client) VALUES(o,'Synthetic automatic prospect',false,false,false);
 INSERT INTO files(id,org_id,created_at,storage_path) VALUES('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',o,now()-interval '91 days',o||'/raw.csv');
 IF EXISTS(SELECT 1 FROM retention_due() AS d(id) WHERE id=o) THEN RAISE EXCEPTION 'UNDELIVERED_PROSPECT_EXPIRED'; END IF;
 INSERT INTO audit_runs(id,org_id,status,tier) VALUES(r,o,'complete',1);
 INSERT INTO reports(id,org_id,run_id,published_at,payload,version,quick_wins) VALUES('ffffffff-ffff-4fff-8fff-ffffffffffff',o,r,now()-interval '91 days','{"totals":{"charges":123}}',1,'[]');
 IF NOT EXISTS(SELECT 1 FROM retention_due() AS d(id) WHERE id=o) THEN RAISE EXCEPTION '90_DAY_PROSPECT_MISSING'; END IF;
 UPDATE files SET created_at=now() WHERE org_id=o;
 IF EXISTS(SELECT 1 FROM retention_due() AS d(id) WHERE id=o) THEN RAISE EXCEPTION 'RECENT_UPLOAD_EXPIRED'; END IF;
 UPDATE files SET created_at=now()-interval '91 days' WHERE org_id=o;
 UPDATE reports SET published_at=now() WHERE org_id=o;
 IF EXISTS(SELECT 1 FROM retention_due() AS d(id) WHERE id=o) THEN RAISE EXCEPTION 'RECENT_REPORT_EXPIRED'; END IF;
 CREATE TABLE public.retention_unclassified_test(org_id uuid REFERENCES organizations);
 BEGIN PERFORM retention_inventory(); EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'RETENTION_UNCLASSIFIED_TABLE' THEN RAISE; END IF; failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'NEW_ORG_TABLE_NOT_REFUSED'; END IF;
 DROP TABLE public.retention_unclassified_test;
 RAISE NOTICE 'RETENTION DATES: undelivered refused, 90-day delivered eligible, recent upload/report refused, new org table fail-closed PASSED';
END$$;
ROLLBACK;

BEGIN;
DO $$DECLARE f regprocedure; r text; BEGIN
 FOREACH f IN ARRAY ARRAY['public.purge_practice_data(uuid,text,uuid)'::regprocedure,'public.retention_finish_batch(uuid,text[],boolean)'::regprocedure,'public.retention_work(boolean,uuid)'::regprocedure,'public.retention_inventory()'::regprocedure,'public.retention_has_detail(jsonb)'::regprocedure,'public.retention_touch()'::regprocedure] LOOP
  FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP IF has_function_privilege(r,f,'EXECUTE') THEN RAISE EXCEPTION 'RETENTION_PRIVATE_EXECUTE:%:%',r,f; END IF; END LOOP;
  IF NOT has_function_privilege('service_role',f,'EXECUTE') THEN RAISE EXCEPTION 'RETENTION_WORKER_EXECUTE_MISSING:%',f; END IF;
 END LOOP;
 IF has_function_privilege('anon','public.admin_retention_status()','EXECUTE') THEN RAISE EXCEPTION 'RETENTION_ANON_STATUS'; END IF;
 IF has_table_privilege('anon','public.retention_purges','SELECT') OR has_table_privilege('authenticated','public.retention_purges','INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'RETENTION_MANIFEST_WRITE'; END IF;
 IF NOT(SELECT relrowsecurity FROM pg_class WHERE oid='public.retention_purges'::regclass) THEN RAISE EXCEPTION 'RETENTION_RLS_OFF'; END IF;
 RAISE NOTICE 'RETENTION ACL: six helpers worker-only, anonymous status refused, manifest writes refused and RLS enabled PASSED';
END$$;
ROLLBACK;
