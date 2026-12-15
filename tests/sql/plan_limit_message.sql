-- Disposable database only, after 0197 is applied there. Everything is rolled back; all rows are synthetic.
BEGIN;
DO $$ BEGIN
 IF current_setting('revlens.disposable',true) IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'DISPOSABLE_TARGET_REQUIRED'; END IF;
END $$;
DO $$
DECLARE v_org uuid:=gen_random_uuid(); v_run uuid:=gen_random_uuid(); v_before jsonb;
BEGIN
 INSERT INTO organizations(id,name,plan,is_test) VALUES(v_org,'Synthetic Plan Practice (TEST)','complete',true);
 UPDATE plan_settings SET limits=jsonb_set(limits,'{tier2_charts_quarter}','20') WHERE plan='complete';
 IF NOT FOUND THEN INSERT INTO plan_settings(plan,price_label,limits) VALUES('complete','Contact us','{"tier2_charts_quarter":20}'); END IF;
 SELECT limits INTO v_before FROM plan_settings WHERE plan='complete';
 INSERT INTO audit_runs(id,org_id,tier,status) VALUES(v_run,v_org,2,'draft');
 -- Rule from the request: 5 providers x 10 charts = 50 needed, 20 allowed, 0 used.
 BEGIN
  INSERT INTO sample_encounters(run_id,org_id) SELECT v_run,v_org FROM generate_series(1,50);
  RAISE EXCEPTION 'OVER_ALLOWANCE_ACCEPTED';
 EXCEPTION WHEN SQLSTATE 'P0403' THEN
  IF SQLERRM<>'PLAN_LIMIT: Your Complete plan includes 20 Tier 2 charts a quarter. This request needs 50 and 20 are left this quarter (0 used). Talk to us to raise the limit.' THEN RAISE EXCEPTION 'WRONG_MESSAGE: %',SQLERRM; END IF;
 END;
 IF EXISTS(SELECT 1 FROM sample_encounters WHERE org_id=v_org) THEN RAISE EXCEPTION 'REFUSED_ROWS_KEPT'; END IF;
 -- Within the allowance: accepted, exactly at the limit too.
 INSERT INTO sample_encounters(run_id,org_id) SELECT v_run,v_org FROM generate_series(1,15);
 BEGIN
  INSERT INTO sample_encounters(run_id,org_id) SELECT v_run,v_org FROM generate_series(1,10);
  RAISE EXCEPTION 'PARTLY_USED_OVER_ACCEPTED';
 EXCEPTION WHEN SQLSTATE 'P0403' THEN
  IF SQLERRM<>'PLAN_LIMIT: Your Complete plan includes 20 Tier 2 charts a quarter. This request needs 10 and 5 are left this quarter (15 used). Talk to us to raise the limit.' THEN RAISE EXCEPTION 'WRONG_PARTIAL_MESSAGE: %',SQLERRM; END IF;
 END;
 INSERT INTO sample_encounters(run_id,org_id) SELECT v_run,v_org FROM generate_series(1,5);
 -- Allowance really used: the original sentence is kept.
 BEGIN
  INSERT INTO sample_encounters(run_id,org_id) VALUES(v_run,v_org);
  RAISE EXCEPTION 'USED_UP_ACCEPTED';
 EXCEPTION WHEN SQLSTATE 'P0403' THEN
  IF SQLERRM<>'PLAN_LIMIT: Your Complete plan includes 20 Tier 2 charts a quarter, and this period''s are used. Talk to us to raise the limit.' THEN RAISE EXCEPTION 'WRONG_USED_MESSAGE: %',SQLERRM; END IF;
 END;
 IF (SELECT count(*) FROM sample_encounters WHERE org_id=v_org)<>20 THEN RAISE EXCEPTION 'COUNT_CHANGED'; END IF;
 IF (SELECT limits FROM plan_settings WHERE plan='complete') IS DISTINCT FROM v_before THEN RAISE EXCEPTION 'PLAN_LIMIT_CHANGED'; END IF;
END $$;
ROLLBACK;
SELECT 'PLAN_LIMIT_MESSAGE_OK' AS result;
