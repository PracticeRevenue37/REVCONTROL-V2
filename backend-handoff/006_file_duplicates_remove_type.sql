-- Items 17, 18, 19: duplicate detection, owner removal before audit, server-side file-type check.
ALTER TABLE public.files ADD COLUMN IF NOT EXISTS content_sha256 text;
ALTER TABLE public.files ADD COLUMN IF NOT EXISTS removed_at timestamptz;
CREATE INDEX IF NOT EXISTS files_dupe_idx ON public.files(org_id, detected_type, content_sha256) WHERE removed_at IS NULL;

-- 17: returns an existing active file with the same hash (or name) and report type.
CREATE OR REPLACE FUNCTION public.find_duplicate_file(p_hash text, p_name text, p_report_type text) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id FROM files WHERE org_id = my_org_id() AND removed_at IS NULL AND detected_type = p_report_type
    AND (content_sha256 = p_hash OR original_name = p_name) ORDER BY created_at DESC LIMIT 1 $$;
GRANT EXECUTE ON FUNCTION public.find_duplicate_file(text, text, text) TO authenticated;

-- 18: owner removes a file only if no audit run has started since it was uploaded; logged.
CREATE OR REPLACE FUNCTION public.owner_remove_file(p_file uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE f files;
BEGIN
  SELECT * INTO f FROM files WHERE id = p_file AND org_id = my_org_id() AND removed_at IS NULL;
  IF NOT FOUND OR NOT is_org_owner(f.org_id) THEN RAISE EXCEPTION 'not allowed' USING ERRCODE = '42501'; END IF;
  IF EXISTS (SELECT 1 FROM audit_runs WHERE org_id = f.org_id AND created_at > f.created_at AND status <> 'draft') THEN
    RAISE EXCEPTION 'This file is already part of an audit.'; END IF;
  UPDATE files SET removed_at = now(), status = 'removed' WHERE id = p_file;
  PERFORM log_event('file_removed', 'files', p_file);
END $$;
GRANT EXECUTE ON FUNCTION public.owner_remove_file(uuid) TO authenticated;
-- Engines and create_sample must add "AND removed_at IS NULL" when selecting files' rows (no other logic change).

-- 19: allowed extensions, enforced in register_file and in storage policy.
CREATE OR REPLACE FUNCTION public.allowed_upload_name(p_name text) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT lower(p_name) ~ '\.(csv|xlsx|xls|txt|835|837|x12|zip)$' $$;
-- Add at the top of register_file():  IF NOT allowed_upload_name(p_original_name) THEN RAISE EXCEPTION 'File type not allowed.'; END IF;
-- Storage: add "AND public.allowed_upload_name(name)" to the INSERT policy on storage.objects for bucket 'uploads'.
-- parse-file already checks content; keep that check (magic bytes) as the second layer.
