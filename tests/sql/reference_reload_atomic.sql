-- Run only on a disposable database with synthetic reference/organization fixtures.
BEGIN;
DO $$
DECLARE v_run uuid; v_rows integer; v_result jsonb;
BEGIN
 INSERT INTO ref_sam(last_name,first_name,version) VALUES('SYNTH_OLD','Test','OLD');
 v_run := ref_reload_begin('sam');
 IF ref_reload_begin('sam') IS NOT NULL THEN RAISE EXCEPTION 'Concurrent reload accepted'; END IF;
 PERFORM ref_reload_staged(v_run,'SYNTH_NEW',2);
 INSERT INTO ref_sam_staging(last_name,first_name,version) VALUES('SYNTH_NEW','Test',v_run::text);
 PERFORM ref_reload_progress(v_run,1);
 BEGIN
  PERFORM sam_activate(v_run);
  RAISE EXCEPTION 'Incomplete activation accepted';
 EXCEPTION WHEN OTHERS THEN
  IF SQLERRM <> 'SAM_RELOAD_INCOMPLETE' THEN RAISE; END IF;
 END;
 IF (SELECT count(*) FROM ref_sam WHERE version='OLD')<>1 THEN RAISE EXCEPTION 'Old list changed before completion'; END IF;
 INSERT INTO ref_sam_staging(last_name,first_name,version,part_offset) VALUES('SYNTH_NEW_2','Test',v_run::text,1);
 PERFORM ref_reload_progress(v_run,2);
 v_rows := sam_activate(v_run);
 IF v_rows<>2 OR (SELECT count(*) FROM ref_sam WHERE version='SYNTH_NEW')<>2 THEN RAISE EXCEPTION 'Complete activation failed'; END IF;
 IF NOT EXISTS(SELECT 1 FROM ref_reload_runs WHERE id=v_run AND status='ok' AND row_count=2 AND finished_at IS NOT NULL) THEN RAISE EXCEPTION 'Result missing'; END IF;
 v_run := ref_reload_begin('sam');
 PERFORM ref_reload_fail(v_run,'SAM_STAGE_FAILED');
 IF (SELECT count(*) FROM ref_sam WHERE version='SYNTH_NEW')<>2 THEN RAISE EXCEPTION 'Failure changed active list'; END IF;
 IF NOT EXISTS(SELECT 1 FROM ref_reload_runs WHERE id=v_run AND status='failed' AND error_code='SAM_STAGE_FAILED' AND finished_at IS NOT NULL) THEN RAISE EXCEPTION 'Failure record missing'; END IF;
 v_result := monitoring_monthly_tick('2026-11-03','11111111-1111-4111-8111-111111111111');
 IF v_result->0->>'reason'<>'No new data' OR v_result->0->>'status'<>'skipped' THEN RAISE EXCEPTION 'No-data reason missing'; END IF;
 IF EXISTS(SELECT 1 FROM audit_runs) THEN RAISE EXCEPTION 'Empty month created audit'; END IF;
 INSERT INTO ref_leie(last_name,first_name,version) VALUES('SYNTH_OLD','Test','OLD');
 v_run := ref_reload_begin('leie');
 PERFORM ref_reload_staged(v_run,'SYNTH_LEIE',2);
 INSERT INTO ref_leie_staging(last_name,first_name,version) VALUES('SYNTH_NEW','Test','SYNTH_LEIE#0');
 BEGIN
  PERFORM leie_activate('SYNTH_LEIE',2);
  RAISE EXCEPTION 'Incomplete OIG activation accepted';
 EXCEPTION WHEN OTHERS THEN
  IF SQLERRM NOT LIKE 'LEIE_INCOMPLETE%' THEN RAISE; END IF;
 END;
 IF (SELECT count(*) FROM ref_leie WHERE version='OLD')<>1 THEN RAISE EXCEPTION 'Partial OIG load exposed'; END IF;
 DELETE FROM ref_leie_staging WHERE version='SYNTH_LEIE#0';
 INSERT INTO ref_leie_staging(last_name,first_name,version) VALUES('SYNTH_NEW','Test','SYNTH_LEIE#0'),('SYNTH_NEW_2','Test','SYNTH_LEIE#0');
 IF leie_activate('SYNTH_LEIE',2)<>2 THEN RAISE EXCEPTION 'Retried OIG part failed'; END IF;
 RAISE NOTICE 'PASS: exclusive reload, incomplete refusal, old-list preservation, atomic activation, success/failure history, No new data skip';
END $$;
ROLLBACK;