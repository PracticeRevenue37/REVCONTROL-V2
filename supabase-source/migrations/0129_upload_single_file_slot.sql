-- "Process again" and column mapping take the same one-at-a-time practice slot as the batch queue.
CREATE OR REPLACE FUNCTION public.claim_upload_slot(p_org uuid, p_file uuid)
 RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
BEGIN
  PERFORM 1 FROM organizations WHERE id = p_org FOR UPDATE;
  IF EXISTS (SELECT 1 FROM files WHERE org_id = p_org AND parent_file_id IS NULL AND id <> p_file AND status IN ('parsing','quarantined')
             AND coalesce(processing_started_at, created_at) > now() - interval '10 minutes') THEN RETURN false; END IF;
  UPDATE files SET status = 'quarantined', validation_status = 'quarantined', processing_started_at = now()
   WHERE id = p_file AND org_id = p_org;
  RETURN FOUND;
END $function$;
REVOKE ALL ON FUNCTION public.claim_upload_slot(uuid, uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_upload_slot(uuid, uuid) TO service_role;