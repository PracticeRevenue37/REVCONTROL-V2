-- PROPOSAL ONLY: do not apply before backup + explicit approval and worker deployment verification.
-- No new tables, RLS, upload switch, limits, audit engines or financial calculations.
-- Standalone review script; migration execution must omit BEGIN/COMMIT when the tool wraps the transaction.
BEGIN;
SET LOCAL lock_timeout = '5s';

DO $$ BEGIN
  IF (SELECT value FROM public.engine_settings WHERE key='uploads.accept_real') IS DISTINCT FROM 'false'::jsonb THEN
    RAISE EXCEPTION 'REAL_UPLOADS_MUST_REMAIN_OFF';
  END IF;
  IF EXISTS (SELECT 1 FROM public.files WHERE status IN ('parsing','quarantined')) THEN
    RAISE EXCEPTION 'WAIT_FOR_ACTIVE_UPLOADS_TO_FINISH';
  END IF;
  IF md5(pg_get_functiondef('public.claim_next_upload_file(uuid)'::regprocedure)) <> 'f57905e91b687bf60ef348ad56211b2d'
    OR md5(pg_get_functiondef('public.claim_upload_slot(uuid,uuid)'::regprocedure)) <> 'afcaa4da025e57cd31868913ae672477'
    OR md5(pg_get_functiondef('public.upload_fail_overdue()'::regprocedure)) <> '6c5a573d34efd022fb3d2a5e2130f1df'
    OR md5(pg_get_functiondef('public.file_processing_guard()'::regprocedure)) <> '167a1e1eb910e9c2453a3290ce32f3e1'
    OR md5(pg_get_functiondef('public.quarantine_new_file()'::regprocedure)) <> 'a4bab6d1b6caae9a2ec9dbaffdc4489c'
    OR md5(pg_get_functiondef('public.audit_wake_worker()'::regprocedure)) <> '1d5ce0fbac2ac36bca7504808a426942' THEN
    RAISE EXCEPTION 'UPLOAD_QUEUE_BASELINE_CHANGED_REVIEW_REQUIRED';
  END IF;
END $$;

-- Waiting is not processing: registration stays uploaded while content validation remains quarantined.
CREATE OR REPLACE FUNCTION public.quarantine_new_file() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN NEW.validation_status:='quarantined'; IF NEW.size_bytes>52428800 THEN RAISE EXCEPTION 'File size limit exceeded'; END IF; RETURN NEW; END $$;

CREATE OR REPLACE FUNCTION public.file_processing_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
  IF TG_OP='UPDATE' AND OLD.error->>'code'='UPLOAD_TIMEOUT' THEN
    IF NEW.status IS DISTINCT FROM OLD.status OR NEW.error IS DISTINCT FROM OLD.error THEN
      RAISE EXCEPTION 'UPLOAD_ATTEMPT_EXPIRED' USING ERRCODE='55000';
    END IF;
    RETURN NEW;
  END IF;
  IF TG_OP='UPDATE' AND OLD.status IN ('parsing','quarantined')
    AND OLD.processing_started_at<=now()-interval '10 minutes' AND NEW.status<>'failed' THEN
    RAISE EXCEPTION 'UPLOAD_ATTEMPT_EXPIRED' USING ERRCODE='55000';
  END IF;
  IF NEW.status IN ('parsing','quarantined') AND (TG_OP='INSERT' OR OLD.status NOT IN ('parsing','quarantined')) THEN
    NEW.processing_started_at:=now();
    NEW.processing_attempt_id:=gen_random_uuid();
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.upload_fail_overdue() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE n integer;
BEGIN
  WITH expired AS (
    UPDATE public.files SET status='failed',
      error=jsonb_build_object('code','UPLOAD_TIMEOUT','message','Failed — please upload again','reason','Processing exceeded 10 minutes.')
    WHERE status IN ('parsing','quarantined')
      AND processing_started_at<=now()-interval '10 minutes'
    RETURNING id,org_id
  ), logged AS (
    INSERT INTO public.audit_log(org_id,action,entity,entity_id)
    SELECT org_id,'upload_processing_timeout','files',id FROM expired
    RETURNING id
  ) SELECT count(*) INTO n FROM logged;
  RETURN n;
END $$;

CREATE FUNCTION public.upload_background_ready() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT true $$;

CREATE OR REPLACE FUNCTION public.claim_next_upload_file(p_org uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_id uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('upload-background-worker',0));
  PERFORM public.upload_fail_overdue();
  IF (SELECT count(*) FROM files WHERE status IN ('parsing','quarantined')) >= 3 THEN RETURN NULL; END IF;
  PERFORM 1 FROM organizations WHERE id=p_org FOR UPDATE;
  IF EXISTS (SELECT 1 FROM files WHERE org_id=p_org AND status IN ('parsing','quarantined')) THEN RETURN NULL; END IF;
  SELECT f.id INTO v_id FROM files f WHERE f.org_id=p_org AND f.status='uploaded'
    AND f.error IS NULL AND f.deleted_at IS NULL
    AND (f.parent_file_id IS NULL OR EXISTS (SELECT 1 FROM files p WHERE p.id=f.parent_file_id AND p.status='parsed'))
    ORDER BY CASE WHEN f.detected_type IN ('835','payment_detail','denial_report') THEN 2
      WHEN f.detected_type IN ('837P','charge_detail') THEN 1 ELSE 0 END,
      f.created_at,f.id LIMIT 1 FOR UPDATE SKIP LOCKED;
  IF v_id IS NOT NULL THEN UPDATE files SET status='quarantined',validation_status='quarantined',processing_started_at=now() WHERE id=v_id; END IF;
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION public.claim_upload_slot(p_org uuid,p_file uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('upload-background-worker',0));
  PERFORM public.upload_fail_overdue();
  IF EXISTS (SELECT 1 FROM files WHERE id=p_file AND org_id=p_org AND status IN ('parsing','quarantined')) THEN RETURN true; END IF;
  IF (SELECT count(*) FROM files WHERE status IN ('parsing','quarantined')) >= 3 THEN RETURN false; END IF;
  PERFORM 1 FROM organizations WHERE id=p_org FOR UPDATE;
  IF EXISTS (SELECT 1 FROM files WHERE org_id=p_org AND id<>p_file AND status IN ('parsing','quarantined')) THEN RETURN false; END IF;
  UPDATE files SET status='quarantined',validation_status='quarantined',processing_started_at=now()
    WHERE id=p_file AND org_id=p_org AND status='uploaded' AND error IS NULL AND deleted_at IS NULL;
  RETURN FOUND;
END $$;

CREATE FUNCTION public.claim_next_background_upload() RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_org uuid; v_file uuid;
BEGIN
  IF NOT pg_try_advisory_xact_lock(hashtextextended('upload-background-worker',0)) THEN RETURN NULL; END IF;
  PERFORM public.upload_fail_overdue();
  IF (SELECT count(*) FROM files WHERE status IN ('parsing','quarantined')) >= 3 THEN RETURN NULL; END IF;
  FOR v_org IN SELECT org_id FROM files WHERE status='uploaded' AND error IS NULL AND deleted_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM files active WHERE active.org_id=files.org_id
      AND active.status IN ('parsing','quarantined'))
    GROUP BY org_id ORDER BY min(created_at) LOOP
    v_file:=public.claim_next_upload_file(v_org);
    IF v_file IS NOT NULL THEN RETURN v_file; END IF;
  END LOOP;
  RETURN NULL;
END $$;

CREATE FUNCTION public.upload_queue_payment_relinks(p_org uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  PERFORM 1 FROM organizations WHERE id=p_org FOR UPDATE;
  IF EXISTS (SELECT 1 FROM files WHERE org_id=p_org AND deleted_at IS NULL
    AND status IN ('uploaded','parsing','quarantined')
    AND (detected_type IS NULL OR detected_type IN ('zip','837P','charge_detail'))) THEN RETURN; END IF;
  UPDATE files SET status='uploaded',error=NULL,processing_started_at=NULL WHERE org_id=p_org AND deleted_at IS NULL
    AND detected_type IN ('835','payment_detail','denial_report')
    AND (status='parsed' OR (status='uploaded' AND error->>'message'=
      'Waiting for the charge detail / 837P file. This file will be read automatically after it.'));
END $$;

CREATE FUNCTION public.upload_refresh_archive(p_file uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE parent uuid;
BEGIN
  SELECT parent_file_id INTO parent FROM files WHERE id=p_file;
  IF parent IS NULL THEN RETURN; END IF;
  UPDATE files p SET row_count=(SELECT coalesce(sum(row_count),0) FROM files WHERE parent_file_id=parent),
    error=jsonb_set(p.error,'{members}',coalesce((
      SELECT jsonb_agg(CASE WHEN c.id IS NULL THEN m ELSE
        m||jsonb_build_object('status',c.status,'rows',coalesce(c.row_count,0)) END ORDER BY ordinal)
      FROM jsonb_array_elements(p.error->'members') WITH ORDINALITY AS entries(m,ordinal)
      LEFT JOIN files c ON c.parent_file_id=parent AND c.id::text=m->>'file_id'
    ),'[]'::jsonb)) WHERE p.id=parent AND p.status='parsed';
END $$;

CREATE FUNCTION public.upload_wake_worker() RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE available integer; runnable integer;
BEGIN
  SELECT greatest(0,3-count(*)) INTO available FROM files WHERE status IN ('parsing','quarantined');
  IF available=0 THEN RETURN false; END IF;
  SELECT count(DISTINCT f.org_id) INTO runnable FROM files f
    WHERE f.status='uploaded' AND f.error IS NULL AND f.deleted_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM files active WHERE active.org_id=f.org_id AND active.status IN ('parsing','quarantined'))
    AND (f.parent_file_id IS NULL OR EXISTS (SELECT 1 FROM files p WHERE p.id=f.parent_file_id AND p.status='parsed'));
  IF runnable=0 THEN RETURN false; END IF;
  PERFORM public.call_app_job('audit-worker');
  RETURN true;
END $$;

CREATE FUNCTION public.upload_queue_wake_trigger() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_org uuid;
BEGIN
  IF TG_OP='INSERT' THEN
    IF EXISTS (SELECT 1 FROM new_files f WHERE f.status='uploaded' AND f.error IS NULL
      AND f.deleted_at IS NULL AND (f.parent_file_id IS NULL OR EXISTS
        (SELECT 1 FROM files p WHERE p.id=f.parent_file_id AND p.status='parsed'))) THEN
      PERFORM public.upload_wake_worker();
    END IF;
  ELSE
    FOR v_org IN SELECT DISTINCT n.org_id FROM new_files n JOIN old_files o USING(id)
      WHERE n.status IS DISTINCT FROM o.status AND n.status IN ('parsed','failed')
        AND n.detected_type IN ('837P','charge_detail') LOOP
      PERFORM public.upload_queue_payment_relinks(v_org);
    END LOOP;
    IF EXISTS (SELECT 1 FROM new_files n JOIN old_files o USING(id)
      WHERE n.status IS DISTINCT FROM o.status AND n.status IN ('uploaded','quarantined','parsed','failed','needs_mapping')) THEN
      PERFORM public.upload_wake_worker();
    END IF;
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER upload_queue_insert_wake AFTER INSERT ON public.files
REFERENCING NEW TABLE AS new_files
FOR EACH STATEMENT EXECUTE FUNCTION public.upload_queue_wake_trigger();
CREATE TRIGGER upload_queue_update_wake AFTER UPDATE ON public.files
REFERENCING OLD TABLE AS old_files NEW TABLE AS new_files
FOR EACH STATEMENT EXECUTE FUNCTION public.upload_queue_wake_trigger();

-- Extend the existing minute reconciliation without changing its audit/reference/Tier 2 conditions.
DO $$ DECLARE definition text;
BEGIN
  SELECT pg_get_functiondef('public.audit_wake_worker()'::regprocedure) INTO definition;
  IF position('IF EXISTS(SELECT 1 FROM pgmq.q_audit_jobs' IN definition)=0 THEN
    RAISE EXCEPTION 'UPLOAD_WAKE_BASELINE_CHANGED';
  END IF;
  definition:=replace(definition,'IF EXISTS(SELECT 1 FROM pgmq.q_audit_jobs',
    'IF public.upload_wake_worker() THEN RETURN true; END IF; IF EXISTS(SELECT 1 FROM pgmq.q_audit_jobs');
  EXECUTE definition;
END $$;

REVOKE ALL ON FUNCTION public.upload_background_ready(),public.claim_next_background_upload(),
  public.upload_queue_payment_relinks(uuid),public.upload_refresh_archive(uuid),public.upload_wake_worker(),
  public.upload_queue_wake_trigger(),public.claim_next_upload_file(uuid),public.claim_upload_slot(uuid,uuid)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.upload_background_ready(),public.claim_next_background_upload(),
  public.upload_queue_payment_relinks(uuid),public.upload_refresh_archive(uuid),public.upload_wake_worker(),
  public.claim_next_upload_file(uuid),public.claim_upload_slot(uuid,uuid) TO service_role;

INSERT INTO public.audit_log(action,entity) VALUES ('install_upload_background_queue','files');
COMMIT;
