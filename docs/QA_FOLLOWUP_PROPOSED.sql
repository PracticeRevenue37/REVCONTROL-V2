-- UNAPPLIED. Fresh backup confirmation + SQL go + disposable CI required.
-- No existing RLS, audit engine, rule checks, or financial calculations change.
BEGIN;

-- Only trusted server tests can attest to a working key and checked synthetic outputs.
CREATE TABLE public.summary_prompt_tests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  prompt_version_id uuid NOT NULL REFERENCES public.prompt_versions(id),
  prompt_fingerprint text NOT NULL,
  working_key boolean NOT NULL,
  checked_cases integer NOT NULL CHECK (checked_cases > 0),
  failed_cases integer NOT NULL CHECK (failed_cases >= 0 AND failed_cases <= checked_cases),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.summary_prompt_tests TO authenticated;
GRANT ALL ON public.summary_prompt_tests TO service_role;
ALTER TABLE public.summary_prompt_tests ENABLE ROW LEVEL SECURITY;
CREATE POLICY summary_tests_admin_read ON public.summary_prompt_tests
  FOR SELECT TO authenticated USING (public.is_admin() AND public.security_session_valid());

CREATE OR REPLACE FUNCTION public.qa_promotion_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r prompt_regressions; s summary_prompt_tests;
BEGIN
  IF TG_OP='UPDATE' AND (NEW.body IS DISTINCT FROM OLD.body OR NEW.model IS DISTINCT FROM OLD.model OR NEW.task IS DISTINCT FROM OLD.task) THEN
    RAISE EXCEPTION 'Create a new prompt version instead of editing';
  END IF;
  IF NEW.is_active AND (TG_OP='INSERT' OR NOT OLD.is_active) THEN
    IF NEW.task='chart_review' THEN
      SELECT * INTO r FROM prompt_regressions WHERE prompt_version_id=NEW.id ORDER BY created_at DESC,id DESC LIMIT 1;
      IF r.id IS NULL OR r.prompt_fingerprint IS DISTINCT FROM qa_prompt_fingerprint(NEW.body,NEW.model)
        OR r.fixture_hash IS DISTINCT FROM '2b50c1500aeecc7369f9b6a4bfcb4bee9357ceccdff6efa7f87d687d8845f825'
        OR r.scorer_version IS DISTINCT FROM 'exact-procedure-v2' OR r.status<>'complete'
        OR NOT qa_regression_pass(r.em_correct,r.em_total,r.procedure_correct,r.procedure_total,r.failed_cases) THEN
        RAISE EXCEPTION 'Regression required: E/M 90%% and procedures 95%%, complete current fixture';
      END IF;
    ELSIF NEW.task='narrative' THEN
      SELECT * INTO s FROM summary_prompt_tests WHERE prompt_version_id=NEW.id ORDER BY created_at DESC,id DESC LIMIT 1;
      IF s.id IS NULL OR s.prompt_fingerprint IS DISTINCT FROM qa_prompt_fingerprint(NEW.body,NEW.model)
        OR NOT s.working_key OR s.failed_cases<>0 THEN
        RAISE EXCEPTION 'SUMMARY_TEST_REQUIRED';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.qa_promotion_guard() FROM PUBLIC,anon,authenticated;

-- Existing active summary remains unchanged. No activation or switch writes.
INSERT INTO public.engine_settings(key,value) VALUES
 ('ai.model_retirements','{"claude-sonnet-4-5":"2026-11-30","claude-sonnet-5":"2027-06-30"}'::jsonb)
ON CONFLICT(key) DO UPDATE SET value=coalesce(engine_settings.value,'{}'::jsonb)||EXCLUDED.value;

CREATE OR REPLACE FUNCTION public.ai_model_retirements()
RETURNS TABLE(model text,retire_on date,tasks text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  WITH dates AS (
    SELECT key model,value::date retire_on FROM jsonb_each_text(
      coalesce((SELECT value FROM engine_settings WHERE key='ai.model_retirements'),'{}'::jsonb))
  ), uses AS (
    SELECT p.model,CASE p.task WHEN 'narrative' THEN 'report summary' WHEN 'chart_review' THEN 'chart review' ELSE p.task END task
    FROM prompt_versions p WHERE p.is_active
    UNION ALL
    SELECT key,value FROM jsonb_each_text(coalesce(
      (SELECT value FROM engine_settings WHERE key='ai.gateway_models'),
      '{"claude-sonnet-5":"Audit Guide, appeal letters"}'::jsonb))
  )
  SELECT u.model,d.retire_on,string_agg(DISTINCT u.task,', ')
  FROM uses u LEFT JOIN dates d ON d.model=u.model GROUP BY u.model,d.retire_on;
$$;
REVOKE ALL ON FUNCTION public.ai_model_retirements() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ai_model_retirements() TO service_role;

-- Retain existing alert branches byte-for-byte; add the missing-date branch only.
DO $migration$
DECLARE old_def text; new_def text;
BEGIN
  SELECT pg_get_functiondef('public.admin_alerts_for_job()'::regprocedure) INTO old_def;
  new_def := replace(old_def,
    'from public.ai_model_retirements() m where m.retire_on <= current_date + 30',
    'from public.ai_model_retirements() m where m.retire_on <= current_date + 30
     union all
     select ''ai_model_date_unknown'', format(''AI model %s (%s): retirement date unknown; confirm the date'',m.model,m.tasks), now()
       from public.ai_model_retirements() m where m.retire_on is null');
  IF new_def=old_def THEN RAISE EXCEPTION 'ALERT_SOURCE_MISMATCH'; END IF;
  EXECUTE new_def;
END $migration$;

-- Complete-list atomic activation, now owned by the active run and scoped cleanup.
CREATE OR REPLACE FUNCTION public.leie_activate(p_version text,p_total integer) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r ref_reload_runs; v_staged integer; v_rows integer;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('ref_reload:leie'));
  SELECT * INTO r FROM ref_reload_runs WHERE dataset='leie' AND version=p_version AND status='running' FOR UPDATE;
  IF r.id IS NULL OR r.source_total IS DISTINCT FROM p_total OR r.processed_rows IS DISTINCT FROM p_total THEN
    RAISE EXCEPTION 'LEIE_RUN_NOT_READY';
  END IF;
  SELECT count(*) INTO v_staged FROM ref_leie_staging
    WHERE version=p_version OR left(version,length(p_version)+1)=p_version||'#';
  IF v_staged<>p_total THEN RAISE EXCEPTION 'LEIE_INCOMPLETE % of %',v_staged,p_total; END IF;
  DELETE FROM ref_leie WHERE true;
  INSERT INTO ref_leie(last_name,first_name,mid_name,npi,dob,excl_type,excl_date,reinstate_date,state,version)
    SELECT DISTINCT ON(last_name,first_name,mid_name,dob,npi,excl_date)
      last_name,first_name,mid_name,npi,dob,excl_type,excl_date,reinstate_date,state,p_version
    FROM ref_leie_staging WHERE version=p_version OR left(version,length(p_version)+1)=p_version||'#'
    ORDER BY last_name,first_name,mid_name,dob,npi,excl_date,reinstate_date NULLS FIRST;
  GET DIAGNOSTICS v_rows=ROW_COUNT;
  DELETE FROM ref_leie_staging WHERE version=p_version OR left(version,length(p_version)+1)=p_version||'#';
  UPDATE ref_datasets SET version=p_version,row_count=v_rows,loaded_at=now(),status='ok',error=NULL,
    pending_version=NULL,pending_offset=NULL,pending_total=NULL WHERE dataset='leie';
  UPDATE ref_reload_runs SET status='ok',row_count=v_rows,finished_at=now(),lease_until=NULL WHERE id=r.id;
  RETURN v_rows;
END $$;
REVOKE ALL ON FUNCTION public.leie_activate(text,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.leie_activate(text,integer) TO service_role;
INSERT INTO public.audit_log(action,entity) VALUES ('qa_followup_safeguards_configured','engine_settings');
COMMIT;