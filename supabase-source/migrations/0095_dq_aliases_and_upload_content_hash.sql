DO $migration$
DECLARE definition text;
BEGIN
 SELECT pg_get_functiondef('public.data_quality_issues(uuid)'::regprocedure) INTO definition;
 definition := replace(definition, 'PARTITION BY patient_hash, dos, cpt, modifier_key, rendering_npi ORDER BY claim_number, claim_id', 'PARTITION BY n.patient_hash, n.dos, n.cpt, n.modifier_key, n.rendering_npi ORDER BY n.claim_number, n.claim_id');
 definition := replace(definition, 'PARTITION BY patient_hash, dos, cpt, modifier_key, rendering_npi, claim_id ORDER BY id', 'PARTITION BY n.patient_hash, n.dos, n.cpt, n.modifier_key, n.rendering_npi, n.claim_id ORDER BY n.id');
 definition := replace(definition, 'nullif(btrim(patient_hash)', 'nullif(btrim(m.patient_hash)');
 definition := replace(definition, 'nullif(btrim(rendering_npi)', 'nullif(btrim(m.rendering_npi)');
 definition := replace(definition, 'NOT (coalesce(modifiers,', 'NOT (coalesce(m.modifiers,');
 EXECUTE definition;
END $migration$;
ALTER TABLE public.files ADD COLUMN IF NOT EXISTS content_sha256 text;
CREATE INDEX IF NOT EXISTS files_content_sha256_idx ON public.files(org_id, content_sha256) WHERE content_sha256 IS NOT NULL;
CREATE OR REPLACE FUNCTION public.bind_upload_content(p_file uuid, p_hash text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE f public.files; existing uuid;
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Not allowed' USING ERRCODE='42501'; END IF;
 IF p_hash !~ '^[0-9a-f]{64}$' OR p_hash IS NULL THEN RAISE EXCEPTION 'Invalid content hash'; END IF;
 SELECT * INTO f FROM public.files WHERE id=p_file;
 IF NOT FOUND THEN RAISE EXCEPTION 'File not found'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(f.org_id::text || p_hash,0));
 SELECT id INTO existing FROM public.files WHERE org_id=f.org_id AND id<>p_file AND content_sha256=p_hash AND status IN ('uploaded','quarantined','parsing','parsed','needs_mapping') ORDER BY created_at,id LIMIT 1;
 IF existing IS NOT NULL THEN RETURN existing; END IF;
 UPDATE public.files SET content_sha256=p_hash WHERE id=p_file;
 RETURN p_file;
END $$;
REVOKE ALL ON FUNCTION public.bind_upload_content(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.bind_upload_content(uuid,text) TO service_role;