-- Run only in a disposable localhost database with the isolated schema fixture.
BEGIN;
INSERT INTO files(id,org_id,detected_type,status,created_at) VALUES
('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000100','837P','parsed',now()),
('00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000100','835','parsed',now()),
('00000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000100','ar_aging','parsed',now()),
('00000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000100',null,'needs_mapping',now());
INSERT INTO claims VALUES ('00000000-0000-0000-0000-000000000200','00000000-0000-0000-0000-000000000100');
INSERT INTO claim_lines VALUES ('00000000-0000-0000-0000-000000000201','00000000-0000-0000-0000-000000000200');
DO $$ BEGIN
 IF (data_quality_report('00000000-0000-0000-0000-000000000100')->>'blocking')::boolean THEN
   RAISE EXCEPTION 'Optional unknown file blocked complete required data'; END IF;
END $$;
DELETE FROM files WHERE detected_type='ar_aging';
DO $$ BEGIN
 IF NOT (data_quality_report('00000000-0000-0000-0000-000000000100')->'blocking_reasons') ? 'missing_ar_aging' THEN
   RAISE EXCEPTION 'Required item 3 did not block'; END IF;
END $$;
INSERT INTO files(id,org_id,status,created_at,processing_started_at) VALUES
('00000000-0000-0000-0000-000000000005','00000000-0000-0000-0000-000000000100','parsing',now(),now()-interval '10 minutes'),
('00000000-0000-0000-0000-000000000006','00000000-0000-0000-0000-000000000100','parsing',now(),now()-interval '9 minutes 59 seconds');
DO $$ BEGIN
 IF upload_fail_overdue() <> 1 THEN RAISE EXCEPTION '10-minute boundary wrong'; END IF;
 IF (SELECT status FROM files WHERE id='00000000-0000-0000-0000-000000000006') <> 'parsing' THEN
   RAISE EXCEPTION 'Failed too early'; END IF;
 IF (SELECT count(*) FROM audit_log WHERE action='upload_processing_timeout') <> 1 THEN
   RAISE EXCEPTION 'Admin alert event missing'; END IF;
 IF upload_fail_overdue() <> 0 THEN RAISE EXCEPTION 'Duplicate timeout alert'; END IF;
 BEGIN
   UPDATE files SET status='parsed',error=null WHERE id='00000000-0000-0000-0000-000000000005';
   RAISE EXCEPTION 'Late completion accepted';
 EXCEPTION WHEN SQLSTATE '55000' THEN NULL;
 END;
END $$;
ROLLBACK;