-- Run only after workers have drained; preserve all stored files and completed ingestion.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.files WHERE status IN ('parsing','quarantined') OR
    (parent_file_id IS NOT NULL AND status='uploaded' AND error IS NULL)) THEN
    RAISE EXCEPTION 'UPLOAD_QUEUE_MUST_DRAIN_BEFORE_UNDO';
  END IF;
END $$;
DROP TRIGGER upload_queue_wake ON public.files;
DROP FUNCTION public.upload_queue_wake_trigger();
DO $$ DECLARE definition text;
BEGIN
  SELECT pg_get_functiondef('public.audit_wake_worker()'::regprocedure) INTO definition;
  definition:=replace(definition,'IF public.upload_wake_worker() THEN RETURN true; END IF; ','');
  EXECUTE definition;
END $$;
CREATE OR REPLACE FUNCTION public.claim_next_upload_file(p_org uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_id uuid;
BEGIN
  PERFORM 1 FROM organizations WHERE id=p_org FOR UPDATE;
  IF EXISTS (SELECT 1 FROM files WHERE org_id=p_org AND parent_file_id IS NULL AND status IN ('parsing','quarantined')
    AND coalesce(processing_started_at,created_at)>now()-interval '10 minutes') THEN RETURN NULL; END IF;
  SELECT id INTO v_id FROM files WHERE org_id=p_org AND parent_file_id IS NULL AND status='uploaded' AND error IS NULL
    ORDER BY created_at,id LIMIT 1 FOR UPDATE SKIP LOCKED;
  IF v_id IS NOT NULL THEN UPDATE files SET status='quarantined',validation_status='quarantined' WHERE id=v_id; END IF;
  RETURN v_id;
END $$;
CREATE OR REPLACE FUNCTION public.claim_upload_slot(p_org uuid,p_file uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  PERFORM 1 FROM organizations WHERE id=p_org FOR UPDATE;
  IF EXISTS (SELECT 1 FROM files WHERE org_id=p_org AND parent_file_id IS NULL AND id<>p_file AND status IN ('parsing','quarantined')
    AND coalesce(processing_started_at,created_at)>now()-interval '10 minutes') THEN RETURN false; END IF;
  UPDATE files SET status='quarantined',validation_status='quarantined',processing_started_at=now()
    WHERE id=p_file AND org_id=p_org;
  RETURN FOUND;
END $$;
DROP FUNCTION public.upload_background_ready(),public.claim_next_background_upload(),
  public.upload_queue_payment_relinks(uuid),public.upload_refresh_archive(uuid),public.upload_wake_worker();
INSERT INTO public.audit_log(action,entity) VALUES ('remove_upload_background_queue','files');
COMMIT;