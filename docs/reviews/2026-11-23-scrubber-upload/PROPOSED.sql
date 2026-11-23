-- PROPOSED ONLY — DO NOT APPLY WITHOUT FIZA'S EXPLICIT "GO" AND CONFIRMED BACKUP.
-- Purpose (Option B): Allow an assigned coder (or admin) with active MFA (AAL2) to upload
-- pre-submission claim scrubber files (837P or charge_detail) for an authorized practice
-- when that practice has a current signed BAA (2026-11-10 + details) AND either
-- uploads.accept_real = true OR organizations.is_test = true.
-- Audit uploads (start_upload_batch, register_file, uploads_insert) remain untouched.
-- Function names match existing plan_features.path_regex ^/(rpc/)?(scrub_[a-z_]+|register_scrub_file)$.

DO $$
DECLARE
  v_batch_md5 text;
  v_reg_md5 text;
  v_access_md5 text;
  v_pol_md5 text;
BEGIN
  SELECT md5(pg_get_functiondef('public.start_upload_batch(integer,bigint)'::regprocedure)) INTO v_batch_md5;
  IF v_batch_md5 IS DISTINCT FROM '6acd56984ff405d2bc341d9348cc5b13' THEN
    RAISE EXCEPTION 'BASELINE_MISMATCH: start_upload_batch md5=%', v_batch_md5;
  END IF;

  SELECT md5(pg_get_functiondef('public.register_scrub_file(text,text,text,bigint)'::regprocedure)) INTO v_reg_md5;
  IF v_reg_md5 IS DISTINCT FROM 'fced7188d037c6c615fa5d710b32e252' THEN
    RAISE EXCEPTION 'BASELINE_MISMATCH: register_scrub_file md5=%', v_reg_md5;
  END IF;

  SELECT md5(pg_get_functiondef('public.scrub_can_access(uuid)'::regprocedure)) INTO v_access_md5;
  IF v_access_md5 IS DISTINCT FROM '2a9715cc5c8d1e8b72202296cfc67e85' THEN
    RAISE EXCEPTION 'BASELINE_MISMATCH: scrub_can_access md5=%', v_access_md5;
  END IF;

  SELECT md5(coalesce(with_check, '')) INTO v_pol_md5
  FROM pg_policies
  WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'uploads_insert';
  IF v_pol_md5 IS DISTINCT FROM '93073475071e3d2094d48516578bac6f' THEN
    RAISE EXCEPTION 'BASELINE_MISMATCH: uploads_insert md5=%', v_pol_md5;
  END IF;

  IF to_regprocedure('public.scrub_start_upload_batch(uuid,integer,bigint)') IS NOT NULL THEN
    RAISE EXCEPTION 'ALREADY_EXISTS: scrub_start_upload_batch';
  END IF;
  IF to_regprocedure('public.scrub_register_file(uuid,text,text,text,bigint)') IS NOT NULL THEN
    RAISE EXCEPTION 'ALREADY_EXISTS: scrub_register_file';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'uploads_scrub_staff_insert'
  ) THEN
    RAISE EXCEPTION 'ALREADY_EXISTS: uploads_scrub_staff_insert';
  END IF;
END $$;

CREATE FUNCTION public.scrub_org_upload_ready(p_org uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT p_org IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.baa_agreements a
      WHERE a.org_id = p_org
        AND a.baa_version = '2026-11-10'
        AND a.signed_at IS NOT NULL
        AND a.signed_ip IS NOT NULL
        AND EXISTS (SELECT 1 FROM public.baa_acceptance_details d WHERE d.agreement_id = a.id)
    )
    AND (
      coalesce((SELECT value FROM public.engine_settings WHERE key = 'uploads.accept_real') = 'true'::jsonb, false)
      OR EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = p_org AND o.is_test)
    );
$function$;

REVOKE ALL ON FUNCTION public.scrub_org_upload_ready(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.scrub_org_upload_ready(uuid) TO authenticated, service_role;

CREATE FUNCTION public.scrub_start_upload_batch(p_org uuid, p_files integer, p_bytes bigint)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE l record; v_id uuid;
BEGIN
  IF p_org IS NULL OR NOT public.scrub_can_access(p_org) THEN
    RAISE EXCEPTION 'NOT_ALLOWED';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.baa_agreements a
    WHERE a.org_id = p_org AND a.baa_version = '2026-11-10'
      AND a.signed_at IS NOT NULL AND a.signed_ip IS NOT NULL
      AND EXISTS (SELECT 1 FROM public.baa_acceptance_details d WHERE d.agreement_id = a.id)
  ) THEN
    RAISE EXCEPTION 'Please sign the BAA before uploading any files';
  END IF;
  IF NOT (
    coalesce((SELECT value FROM public.engine_settings WHERE key = 'uploads.accept_real') = 'true'::jsonb, false)
    OR EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = p_org AND o.is_test)
  ) THEN
    RAISE EXCEPTION 'Uploads open soon — our team will contact you to schedule your audit.';
  END IF;
  PERFORM 1 FROM public.organizations WHERE id = p_org FOR UPDATE;
  SELECT * INTO l FROM public.upload_limits(p_org);
  IF p_files IS NULL OR p_files < 1 OR p_files > l.max_batch_files THEN
    RAISE EXCEPTION 'You can upload up to % files at a time. Split the rest into another upload.', l.max_batch_files;
  END IF;
  IF p_bytes IS NULL OR p_bytes < 0 OR p_bytes > l.max_batch_bytes THEN
    RAISE EXCEPTION 'One upload can be up to % MB in total. Split the rest into another upload.', l.max_batch_bytes / 1024 / 1024;
  END IF;
  IF l.used_today + l.reserved + p_files > l.max_daily_files THEN
    RAISE EXCEPTION 'Daily upload limit reached — try again tomorrow or contact support';
  END IF;
  INSERT INTO public.upload_batches(org_id, created_by, planned_files, planned_bytes)
  VALUES (p_org, auth.uid(), p_files, p_bytes)
  RETURNING id INTO v_id;
  RETURN v_id;
END $function$;

REVOKE ALL ON FUNCTION public.scrub_start_upload_batch(uuid, integer, bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.scrub_start_upload_batch(uuid, integer, bigint) TO authenticated, service_role;

CREATE FUNCTION public.scrub_register_file(
  p_org uuid,
  p_storage_path text,
  p_original_name text,
  p_report_type text,
  p_size_bytes bigint
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE v_id uuid; b public.upload_batches; l record;
BEGIN
  IF p_org IS NULL OR NOT public.scrub_can_access(p_org) THEN
    RAISE EXCEPTION 'NOT_ALLOWED';
  END IF;
  IF NOT public.scrub_org_upload_ready(p_org) THEN
    RAISE EXCEPTION 'Uploads open soon — our team will contact you to schedule your audit.';
  END IF;
  IF p_report_type NOT IN ('837P', 'charge_detail') THEN
    RAISE EXCEPTION 'BAD_TYPE';
  END IF;
  IF split_part(p_storage_path, '/', 1) <> p_org::text THEN
    RAISE EXCEPTION 'Invalid storage path';
  END IF;
  IF p_size_bytes IS NULL OR p_size_bytes < 0 OR p_size_bytes > 50 * 1024 * 1024 THEN
    RAISE EXCEPTION 'Files over 50 MB are not accepted';
  END IF;
  SELECT * INTO b FROM public.upload_batches
  WHERE id::text = split_part(p_storage_path, '/', 2)
    AND org_id = p_org
    AND created_by = auth.uid()
  FOR UPDATE;
  IF NOT FOUND OR b.closes_at <= now() THEN
    RAISE EXCEPTION 'This upload has expired. Please start the upload again.';
  END IF;
  IF b.registered_files >= b.planned_files OR b.registered_bytes + p_size_bytes > b.planned_bytes THEN
    RAISE EXCEPTION 'This upload is larger than planned. Please start the upload again.';
  END IF;
  SELECT * INTO l FROM public.upload_limits(p_org);
  IF l.used_today + l.reserved > l.max_daily_files THEN
    RAISE EXCEPTION 'Daily upload limit reached — try again tomorrow or contact support';
  END IF;
  UPDATE public.upload_batches
  SET registered_files = registered_files + 1,
      registered_bytes = registered_bytes + p_size_bytes
  WHERE id = b.id;
  INSERT INTO public.files(
    org_id, uploaded_by, storage_path, original_name, detected_type, status, size_bytes, batch_id, intake_purpose
  )
  VALUES (
    p_org, auth.uid(), p_storage_path, p_original_name, p_report_type, 'uploaded', p_size_bytes, b.id, 'pre_submission'
  )
  RETURNING id INTO v_id;
  INSERT INTO public.audit_log(actor_id, org_id, action, entity, entity_id)
  VALUES (auth.uid(), p_org, 'upload_scrub_file', 'files', v_id);
  RETURN v_id;
END $function$;

REVOKE ALL ON FUNCTION public.scrub_register_file(uuid, text, text, text, bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.scrub_register_file(uuid, text, text, text, bigint) TO authenticated, service_role;

CREATE POLICY uploads_scrub_staff_insert
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'uploads'
  AND public.current_app_role() IN ('coder', 'admin')
  AND (storage.foldername(name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  AND public.scrub_can_access(((storage.foldername(name))[1])::uuid)
  AND public.scrub_org_upload_ready(((storage.foldername(name))[1])::uuid)
  AND lower(name) !~ '\.(exe|bat|cmd|sh|js|msi|dll|ps1|vbs|jar|com|scr)$'
  AND EXISTS (
    SELECT 1 FROM public.upload_batches b
    WHERE b.id::text = (storage.foldername(name))[2]
      AND b.org_id = ((storage.foldername(name))[1])::uuid
      AND b.created_by = auth.uid()
      AND b.closes_at > now()
      AND b.registered_files < b.planned_files
  )
);