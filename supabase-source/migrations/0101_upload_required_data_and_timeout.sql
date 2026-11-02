ALTER TABLE public.files ADD COLUMN processing_started_at timestamptz;
ALTER TABLE public.files ADD COLUMN processing_attempt_id uuid;

CREATE OR REPLACE FUNCTION public.file_processing_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.error->>'code' = 'UPLOAD_TIMEOUT' THEN
    IF NEW.status IS DISTINCT FROM OLD.status OR NEW.error IS DISTINCT FROM OLD.error THEN
      RAISE EXCEPTION 'UPLOAD_ATTEMPT_EXPIRED' USING ERRCODE = '55000';
    END IF;
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.status IN ('parsing','quarantined')
     AND coalesce(OLD.processing_started_at, OLD.created_at) <= now() - interval '10 minutes'
     AND NEW.status <> 'failed' THEN
    RAISE EXCEPTION 'UPLOAD_ATTEMPT_EXPIRED' USING ERRCODE = '55000';
  END IF;
  IF NEW.status = 'quarantined' AND (TG_OP = 'INSERT' OR OLD.status NOT IN ('parsing','quarantined')) THEN
    NEW.processing_started_at := now();
    NEW.processing_attempt_id := gen_random_uuid();
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER file_processing_guard BEFORE INSERT OR UPDATE OF status, error
ON public.files FOR EACH ROW EXECUTE FUNCTION public.file_processing_guard();

CREATE OR REPLACE FUNCTION public.upload_fail_overdue() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n integer;
BEGIN
  WITH expired AS (
    UPDATE public.files SET status = 'failed',
      error = jsonb_build_object('code','UPLOAD_TIMEOUT','message','Failed — please upload again','reason','Processing exceeded 10 minutes.')
    WHERE status IN ('parsing','quarantined')
      AND coalesce(processing_started_at,created_at) <= now() - interval '10 minutes'
    RETURNING id,org_id
  ), logged AS (
    INSERT INTO public.audit_log(org_id,action,entity,entity_id,metadata)
    SELECT org_id,'upload_processing_timeout','files',id,jsonb_build_object('code','UPLOAD_TIMEOUT') FROM expired
    RETURNING id
  ) SELECT count(*) INTO n FROM logged;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.upload_fail_overdue() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.upload_fail_overdue() TO service_role;

CREATE OR REPLACE FUNCTION public.audit_wake_worker() RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.upload_fail_overdue();
  PERFORM public.audit_cancel_overdue();
  PERFORM public.audit_recover_missing_queue();
  IF EXISTS(SELECT 1 FROM pgmq.q_audit_jobs WHERE vt <= now()) THEN
    PERFORM public.call_app_job('audit-worker'); RETURN true;
  END IF;
  RETURN false;
END $$;
REVOKE ALL ON FUNCTION public.audit_wake_worker() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.audit_wake_worker() TO service_role;

CREATE OR REPLACE FUNCTION public.data_quality_report(p_org uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE total bigint; flagged bigint; issues jsonb; blocking text[] := '{}'; unmapped bigint; missing_charge bigint;
BEGIN
  IF NOT public.dq_can_read(p_org) THEN RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501'; END IF;
  SELECT count(*) INTO total FROM claim_lines cl JOIN claims c ON c.id = cl.claim_id WHERE c.org_id = p_org;
  WITH d AS (SELECT * FROM public.data_quality_issues(p_org))
  SELECT (SELECT count(DISTINCT line_id) FROM d WHERE issue <> 'payer_unconfirmed'),
         (SELECT count(*) FROM d WHERE issue = 'missing_charge'),
         (SELECT coalesce(jsonb_agg(jsonb_build_object('code', issue, 'count', n) ORDER BY n DESC), '[]'::jsonb)
            FROM (SELECT issue, count(*) n FROM d GROUP BY issue) s)
    INTO flagged, missing_charge, issues;
  SELECT count(*) INTO unmapped FROM files WHERE org_id = p_org AND status = 'needs_mapping';
  IF total = 0 THEN blocking := array_append(blocking, 'no_claim_lines'); END IF;
  IF missing_charge > 0 THEN blocking := array_append(blocking, 'missing_charge'); END IF;
  IF NOT EXISTS(SELECT 1 FROM files WHERE org_id=p_org AND status='parsed' AND detected_type IN('837P','charge_detail')) THEN
    blocking := array_append(blocking,'missing_claims_file');
  END IF;
  IF NOT EXISTS(SELECT 1 FROM files WHERE org_id=p_org AND status='parsed' AND detected_type IN('835','payment_detail')) THEN
    blocking := array_append(blocking,'missing_835');
  END IF;
  IF NOT EXISTS(SELECT 1 FROM files WHERE org_id=p_org AND status='parsed' AND detected_type='ar_aging') THEN
    blocking := array_append(blocking,'missing_ar_aging');
  END IF;
  RETURN jsonb_build_object('total_lines',total,'passed_lines',total-flagged,
    'score',CASE WHEN total=0 THEN 0 ELSE floor(100.0*(total-flagged)/total)::int END,
    'blocking',cardinality(blocking)>0,'blocking_reasons',to_jsonb(blocking),
    'files_missing_columns',unmapped,'issues',issues,'checked_at',now());
END $$;

CREATE OR REPLACE FUNCTION public.admin_alerts() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
SELECT CASE WHEN public.is_admin() THEN public.admin_alerts_for_job()
  || coalesce((SELECT jsonb_agg(jsonb_build_object('kind','queue_missing','message',m.waiting_engines||' audit engine(s) waiting over 15 minutes with no queue entry','at',m.oldest_at)) FROM public.audit_missing_queue_runs() m),'[]'::jsonb)
  || coalesce((SELECT jsonb_agg(jsonb_build_object('kind','queue_recovered','message','Missing audit queue entry recovered; check audit progress','at',l.at)) FROM audit_log l WHERE l.action='audit_queue_missing_requeued' AND l.at>now()-interval '24 hours'),'[]'::jsonb)
  || coalesce((SELECT jsonb_agg(jsonb_build_object('kind','upload_timeout','message','Upload processing exceeded 10 minutes; please upload again','at',l.at)) FROM audit_log l WHERE l.action='upload_processing_timeout' AND l.at>now()-interval '7 days'),'[]'::jsonb)
  ELSE '[]'::jsonb END;
$$;