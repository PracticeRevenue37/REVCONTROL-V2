SET LOCAL lock_timeout = '5s';

DO $$ BEGIN
  IF (SELECT value FROM public.engine_settings WHERE key='uploads.accept_real') IS DISTINCT FROM 'false'::jsonb THEN
    RAISE EXCEPTION 'REAL_UPLOADS_MUST_REMAIN_OFF';
  END IF;
END $$;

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
    AND f.error IS NULL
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
    WHERE id=p_file AND org_id=p_org AND status='uploaded' AND error IS NULL;
  RETURN FOUND;
END $$;

CREATE OR REPLACE FUNCTION public.claim_next_background_upload() RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_org uuid; v_file uuid;
BEGIN
  IF NOT pg_try_advisory_xact_lock(hashtextextended('upload-background-worker',0)) THEN RETURN NULL; END IF;
  PERFORM public.upload_fail_overdue();
  IF (SELECT count(*) FROM files WHERE status IN ('parsing','quarantined')) >= 3 THEN RETURN NULL; END IF;
  FOR v_org IN SELECT org_id FROM files WHERE status='uploaded' AND error IS NULL
    AND NOT EXISTS (SELECT 1 FROM files active WHERE active.org_id=files.org_id
      AND active.status IN ('parsing','quarantined'))
    GROUP BY org_id ORDER BY min(created_at) LOOP
    v_file:=public.claim_next_upload_file(v_org);
    IF v_file IS NOT NULL THEN RETURN v_file; END IF;
  END LOOP;
  RETURN NULL;
END $$;

CREATE OR REPLACE FUNCTION public.upload_queue_payment_relinks(p_org uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  PERFORM 1 FROM organizations WHERE id=p_org FOR UPDATE;
  IF EXISTS (SELECT 1 FROM files WHERE org_id=p_org
    AND status IN ('uploaded','parsing','quarantined')
    AND (detected_type IS NULL OR detected_type IN ('zip','837P','charge_detail'))) THEN RETURN; END IF;
  UPDATE files SET status='uploaded',error=NULL,processing_started_at=NULL WHERE org_id=p_org
    AND detected_type IN ('835','payment_detail','denial_report')
    AND (status='parsed' OR (status='uploaded' AND error->>'message'=
      'Waiting for the charge detail / 837P file. This file will be read automatically after it.'));
END $$;

CREATE OR REPLACE FUNCTION public.upload_wake_worker() RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE available integer; runnable integer;
BEGIN
  SELECT greatest(0,3-count(*)) INTO available FROM files WHERE status IN ('parsing','quarantined');
  IF available=0 THEN RETURN false; END IF;
  SELECT count(DISTINCT f.org_id) INTO runnable FROM files f
    WHERE f.status='uploaded' AND f.error IS NULL
    AND NOT EXISTS (SELECT 1 FROM files active WHERE active.org_id=f.org_id AND active.status IN ('parsing','quarantined'))
    AND (f.parent_file_id IS NULL OR EXISTS (SELECT 1 FROM files p WHERE p.id=f.parent_file_id AND p.status='parsed'));
  IF runnable=0 THEN RETURN false; END IF;
  PERFORM public.call_app_job('audit-worker');
  RETURN true;
END $$;

CREATE OR REPLACE FUNCTION public.upload_queue_wake_trigger() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_org uuid;
BEGIN
  IF TG_OP='INSERT' THEN
    IF EXISTS (SELECT 1 FROM new_files f WHERE f.status='uploaded' AND f.error IS NULL
      AND (f.parent_file_id IS NULL OR EXISTS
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

INSERT INTO public.audit_log(action,entity) VALUES ('fix_upload_background_queue_columns','files');