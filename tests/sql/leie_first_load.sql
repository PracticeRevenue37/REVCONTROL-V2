-- Disposable database only, after 0196 is applied there. Everything is rolled back; all rows are synthetic.
BEGIN;
DO $$ BEGIN
 IF current_setting('revlens.disposable',true) IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'DISPOSABLE_TARGET_REQUIRED'; END IF;
END $$;
DO $$
DECLARE v_run uuid; result integer;
BEGIN
 DELETE FROM ref_reload_runs WHERE dataset='leie';
 DELETE FROM ref_leie WHERE true;
 DELETE FROM ref_leie_staging WHERE true;
 DELETE FROM ref_datasets WHERE dataset='leie';
 INSERT INTO ref_datasets(dataset,row_count,status,error) VALUES('leie',NULL,'failed','LEIE_ACTIVATE_FAILED_ERROR_HTTP_NA');
 INSERT INTO ref_reload_runs(dataset,status,version,source_total,processed_rows) VALUES('leie','running','QA-FIRST',100,100) RETURNING id INTO v_run;
 INSERT INTO ref_leie_staging(last_name,first_name,excl_date,version) SELECT 'Synthetic'||g,'Control',date '2020-01-01','QA-FIRST#0' FROM generate_series(1,100) g;
 -- Empty list and no recorded count: still refused.
 BEGIN PERFORM leie_activate('QA-FIRST',100); RAISE EXCEPTION 'EMPTY_WITHOUT_BASELINE_ACCEPTED';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'LEIE_COUNT_OUT_OF_RANGE' THEN RAISE; END IF; END;
 UPDATE ref_datasets SET row_count=0 WHERE dataset='leie';
 BEGIN PERFORM leie_activate('QA-FIRST',100); RAISE EXCEPTION 'ZERO_BASELINE_ACCEPTED';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'LEIE_COUNT_OUT_OF_RANGE' THEN RAISE; END IF; END;
 -- Empty list, recorded count more than 5% away (100 staged vs 106 and vs 94): refused.
 UPDATE ref_datasets SET row_count=106 WHERE dataset='leie';
 BEGIN PERFORM leie_activate('QA-FIRST',100); RAISE EXCEPTION 'FIRST_LOAD_TOO_SMALL_ACCEPTED';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'LEIE_COUNT_OUT_OF_RANGE' THEN RAISE; END IF; END;
 UPDATE ref_datasets SET row_count=94 WHERE dataset='leie';
 BEGIN PERFORM leie_activate('QA-FIRST',100); RAISE EXCEPTION 'FIRST_LOAD_TOO_LARGE_ACCEPTED';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'LEIE_COUNT_OUT_OF_RANGE' THEN RAISE; END IF; END;
 IF (SELECT count(*) FROM ref_leie)<>0 THEN RAISE EXCEPTION 'REFUSED_LOAD_WROTE_ROWS'; END IF;
 -- Empty list, recorded count exactly 5% away: first load activates.
 UPDATE ref_datasets SET row_count=105 WHERE dataset='leie';
 result:=leie_activate('QA-FIRST',100);
 IF result<>100 OR (SELECT count(*) FROM ref_leie WHERE version='QA-FIRST')<>100 THEN RAISE EXCEPTION 'FIRST_LOAD_NOT_ACTIVATED'; END IF;
 IF NOT EXISTS(SELECT 1 FROM ref_datasets WHERE dataset='leie' AND status='ok' AND row_count=100 AND error IS NULL) THEN RAISE EXCEPTION 'STATUS_NOT_UPDATED'; END IF;
 IF NOT EXISTS(SELECT 1 FROM ref_reload_runs WHERE id=v_run AND status='ok' AND row_count=100) THEN RAISE EXCEPTION 'RUN_NOT_FINISHED'; END IF;
 IF (SELECT count(*) FROM ref_leie_staging)<>0 THEN RAISE EXCEPTION 'STAGING_KEPT'; END IF;
 IF NOT EXISTS(SELECT 1 FROM audit_log WHERE entity_id=v_run AND action LIKE 'leie_activation_counts:%"previous_rows": 0%') THEN RAISE EXCEPTION 'FIRST_LOAD_AUDIT_MISSING'; END IF;
 -- Non-empty list: the current list is the baseline, whatever count is recorded.
 UPDATE ref_datasets SET row_count=1000 WHERE dataset='leie';
 INSERT INTO ref_reload_runs(dataset,status,version,source_total,processed_rows) VALUES('leie','running','QA-NEXT',96,96);
 INSERT INTO ref_leie_staging(last_name,first_name,excl_date,version) SELECT 'Synthetic'||g,'Control',date '2020-01-01','QA-NEXT#0' FROM generate_series(1,96) g;
 IF leie_activate('QA-NEXT',96)<>96 THEN RAISE EXCEPTION 'NORMAL_RELOAD_CHANGED'; END IF;
 INSERT INTO ref_reload_runs(dataset,status,version,source_total,processed_rows) VALUES('leie','running','QA-SMALL',90,90);
 INSERT INTO ref_leie_staging(last_name,first_name,excl_date,version) SELECT 'Synthetic'||g,'Control',date '2020-01-01','QA-SMALL#0' FROM generate_series(1,90) g;
 BEGIN PERFORM leie_activate('QA-SMALL',90); RAISE EXCEPTION 'NORMAL_GUARD_WEAKENED';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'LEIE_COUNT_OUT_OF_RANGE' THEN RAISE; END IF; END;
 IF (SELECT count(*) FROM ref_leie WHERE version='QA-NEXT')<>96 THEN RAISE EXCEPTION 'ACTIVE_LIST_CHANGED_BY_REFUSAL'; END IF;
END $$;
ROLLBACK;
SELECT 'LEIE_FIRST_LOAD_OK' AS result;
