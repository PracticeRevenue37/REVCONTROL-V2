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

-- Full definition: unchanged existing branches plus missing-date and small-list alerts.
CREATE OR REPLACE FUNCTION public.admin_alerts_for_job()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(jsonb_agg(a), '[]') from (
    select 'failed_run' as kind, format('%s audit run failed (%s)', o.name, r.id) as message, r.created_at as at
      from audit_runs r join organizations o on o.id = r.org_id where r.status = 'failed' and r.created_at > now() - interval '7 days'
    union all
    select 'reference_refresh', format('Reference refresh failed: %s', dataset), loaded_at from ref_datasets where status = 'failed'
    union all
    select 'reference_overdue', format('Reference data overdue: %s', string_agg(s.dataset, ', ' order by s.dataset)), now()
      from public.ref_due_status() s where s.state = 'overdue' having count(*) > 0
    union all
    select 'crm_failures', format('%s CRM sync failures in the last hour', count(*)), max(at) from crm_sync_log
      where status = 'failed' and at > now() - interval '1 hour' having count(*) > 3
    union all
    select 'exclusion_review', format('%s exclusion match(es) waiting for review', count(*)), max(checked_at) from exclusion_checks
      where result in ('possible_match','confirmed_match') and review_decision is null having count(*) > 0
    union all
    select 'qa_backlog', format('%s encounter(s) in the QA queue for more than 2 business days', count(*)), min(r.created_at)
      from sample_encounters e join audit_runs r on r.id = e.run_id
      where e.review_status in ('ai_done','ai_failed') and r.status in ('running','qa_pending')
        and (select count(*) from generate_series(r.created_at::date + 1, current_date, interval '1 day') d
             where extract(isodow from d) < 6) > 2
      having count(*) > 0
    union all
    select 'deletion_request', format('Deletion request from %s', o.name), d.created_at
      from deletion_requests d join organizations o on o.id = d.org_id where d.status = 'pending'
    union all
    select 'staff_mfa_removal_blocked', format('Staff MFA removal blocked: %s (signed out everywhere, must set up again)', coalesce(p.full_name, 'staff user')), e.created_at
      from security_events e left join profiles p on p.id = e.user_id
      where e.kind = 'staff_mfa_removal_blocked' and e.created_at > now() - interval '7 days'
    union all
    select 'ai_model_retiring', format('AI model %s (%s) %s on %s; activate a prompt version with a supported model',
             m.model, m.tasks, case when m.retire_on < current_date then 'was retired' else 'retires' end, to_char(m.retire_on, 'DD Mon YYYY')), now()
      from public.ai_model_retirements() m where m.retire_on <= current_date + 30
    union all
    select 'ai_model_date_unknown', format('AI model %s (%s): retirement date unknown; confirm the date',m.model,m.tasks), now()
      from public.ai_model_retirements() m where m.retire_on is null
    union all
    select 'leie_list_too_small', 'LEIE_LIST_TOO_SMALL: replacement below 90%; active list retained; admin review required', r.started_at
      from public.ref_reload_runs r where r.dataset='leie' and r.status='running'
      and r.error_code='LEIE_LIST_TOO_SMALL'
  ) a
$function$;
REVOKE ALL ON FUNCTION public.admin_alerts_for_job() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.admin_alerts_for_job() TO service_role;

-- New approval table: no browser writes; one exact, short-lived approval per staged run.
CREATE TABLE public.leie_activation_approvals (
  run_id uuid PRIMARY KEY REFERENCES public.ref_reload_runs(id),
  approved_by uuid NOT NULL,
  approved_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 1 AND 140),
  staged_fingerprint text NOT NULL,
  active_fingerprint text NOT NULL,
  staged_count integer NOT NULL,
  active_count integer NOT NULL
);
GRANT SELECT ON public.leie_activation_approvals TO authenticated;
GRANT ALL ON public.leie_activation_approvals TO service_role;
ALTER TABLE public.leie_activation_approvals ENABLE ROW LEVEL SECURITY;
CREATE POLICY leie_approvals_admin_read ON public.leie_activation_approvals
  FOR SELECT TO authenticated USING (public.is_admin() AND public.security_session_valid());

-- Hash the entire rows, without persisting source identities in the approval/audit record.
CREATE OR REPLACE FUNCTION public.leie_list_fingerprint(p_version text DEFAULT NULL)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT encode(sha256(convert_to(coalesce(string_agg(row_hash,',' ORDER BY row_hash),''),'UTF8')),'hex')
  FROM (
    SELECT encode(sha256(convert_to(to_jsonb(l)::text,'UTF8')),'hex') row_hash
      FROM public.ref_leie l WHERE p_version IS NULL
    UNION ALL
    SELECT encode(sha256(convert_to(to_jsonb(s)::text,'UTF8')),'hex')
      FROM public.ref_leie_staging s WHERE p_version IS NOT NULL
      AND (s.version=p_version OR left(s.version,length(p_version)+1)=p_version||'#')
  ) rows;
$$;
REVOKE ALL ON FUNCTION public.leie_list_fingerprint(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.leie_list_fingerprint(text) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_approve_leie_activation(p_run uuid,p_reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r ref_reload_runs; v_staged integer; v_unique integer; v_active integer;
BEGIN
  PERFORM public.require_admin();
  PERFORM public.security_require_step_up();
  IF p_reason IS NULL OR length(btrim(p_reason)) NOT BETWEEN 1 AND 140 THEN
    RAISE EXCEPTION 'LEIE_REASON_REQUIRED';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('ref_reload:leie'));
  LOCK TABLE public.ref_leie,public.ref_leie_staging IN SHARE ROW EXCLUSIVE MODE;
  SELECT * INTO r FROM public.ref_reload_runs WHERE id=p_run AND dataset='leie'
    AND status='running' AND error_code='LEIE_LIST_TOO_SMALL' FOR UPDATE;
  IF r.id IS NULL OR r.source_total IS NULL OR r.source_total<1 OR r.processed_rows IS DISTINCT FROM r.source_total THEN
    RAISE EXCEPTION 'LEIE_RUN_NOT_READY';
  END IF;
  SELECT count(*) INTO v_staged FROM public.ref_leie_staging
    WHERE version=r.version OR left(version,length(r.version)+1)=r.version||'#';
  IF v_staged<>r.source_total THEN RAISE EXCEPTION 'LEIE_INCOMPLETE'; END IF;
  SELECT count(*) INTO v_unique FROM (
    SELECT DISTINCT last_name,first_name,mid_name,dob,npi,excl_date FROM public.ref_leie_staging
    WHERE version=r.version OR left(version,length(r.version)+1)=r.version||'#'
  ) deduped;
  SELECT count(*) INTO v_active FROM public.ref_leie;
  IF v_unique<1 OR v_unique::numeric*100>=v_active::numeric*90 THEN
    RAISE EXCEPTION 'LEIE_OVERRIDE_NOT_REQUIRED';
  END IF;
  INSERT INTO public.leie_activation_approvals(run_id,approved_by,expires_at,reason,staged_fingerprint,active_fingerprint,staged_count,active_count)
    VALUES(r.id,auth.uid(),now()+interval '5 minutes',btrim(p_reason),public.leie_list_fingerprint(r.version),public.leie_list_fingerprint(),v_unique,v_active)
    ON CONFLICT(run_id) DO UPDATE SET approved_by=EXCLUDED.approved_by,approved_at=now(),expires_at=EXCLUDED.expires_at,
      reason=EXCLUDED.reason,staged_fingerprint=EXCLUDED.staged_fingerprint,active_fingerprint=EXCLUDED.active_fingerprint,
      staged_count=EXCLUDED.staged_count,active_count=EXCLUDED.active_count;
  UPDATE public.ref_reload_runs SET lease_until=NULL WHERE id=r.id;
  INSERT INTO public.audit_log(actor_id,action,entity,entity_id)
    VALUES(auth.uid(),'leie_small_list_approved','ref_reload_runs',r.id);
END $$;
REVOKE ALL ON FUNCTION public.admin_approve_leie_activation(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_approve_leie_activation(uuid,text) TO authenticated,service_role;

-- Complete-list activation is owned/locked. NULL means held for admin review, NOT success.
CREATE OR REPLACE FUNCTION public.leie_activate(p_version text,p_total integer) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r ref_reload_runs; v_staged integer; v_rows integer; v_unique integer; v_active integer; approval leie_activation_approvals;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('ref_reload:leie'));
  LOCK TABLE public.ref_leie,public.ref_leie_staging IN SHARE ROW EXCLUSIVE MODE;
  SELECT * INTO r FROM ref_reload_runs WHERE dataset='leie' AND version=p_version AND status='running' FOR UPDATE;
  IF r.id IS NULL OR p_total IS NULL OR p_total<1 OR r.source_total IS DISTINCT FROM p_total OR r.processed_rows IS DISTINCT FROM p_total THEN
    RAISE EXCEPTION 'LEIE_RUN_NOT_READY';
  END IF;
  SELECT count(*) INTO v_staged FROM ref_leie_staging
    WHERE version=p_version OR left(version,length(p_version)+1)=p_version||'#';
  IF v_staged<>p_total THEN RAISE EXCEPTION 'LEIE_INCOMPLETE'; END IF;
  SELECT count(*) INTO v_unique FROM (
    SELECT DISTINCT last_name,first_name,mid_name,dob,npi,excl_date FROM ref_leie_staging
      WHERE version=p_version OR left(version,length(p_version)+1)=p_version||'#'
  ) deduped;
  SELECT count(*) INTO v_active FROM ref_leie;
  IF v_unique::numeric*100<v_active::numeric*90 THEN
    SELECT * INTO approval FROM public.leie_activation_approvals WHERE run_id=r.id FOR UPDATE;
    IF approval.run_id IS NULL OR approval.expires_at<=now()
      OR approval.staged_count<>v_unique OR approval.active_count<>v_active
      OR approval.staged_fingerprint IS DISTINCT FROM public.leie_list_fingerprint(p_version)
      OR approval.active_fingerprint IS DISTINCT FROM public.leie_list_fingerprint() THEN
      -- Commit a fixed held code so the job alert reader can report it. No exception rollback.
      UPDATE ref_reload_runs SET error_code='LEIE_LIST_TOO_SMALL',lease_until=now()+interval '3 minutes' WHERE id=r.id;
      RETURN NULL;
    END IF;
  END IF;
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
  UPDATE ref_reload_runs SET status='ok',row_count=v_rows,finished_at=now(),lease_until=NULL,error_code=NULL WHERE id=r.id;
  -- Consume approval, but retain its history and hash-chain event.
  UPDATE public.leie_activation_approvals SET expires_at=now() WHERE run_id=r.id;
  RETURN v_rows;
END $$;
REVOKE ALL ON FUNCTION public.leie_activate(text,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.leie_activate(text,integer) TO service_role;
INSERT INTO public.audit_log(action,entity) VALUES ('qa_followup_safeguards_configured','engine_settings');
COMMIT;
