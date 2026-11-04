-- Reload a legacy-unverified active ICD-10 release from CMS under a separate id; the old rows stay active until the new copy passes activation checks, then both switch in one transaction.
ALTER TABLE public.ref_icd10_releases ADD COLUMN replaces text REFERENCES public.ref_icd10_releases(id);
ALTER TABLE public.ref_icd10_releases DROP CONSTRAINT icd10_release_status;
ALTER TABLE public.ref_icd10_releases ADD CONSTRAINT icd10_release_status CHECK (status = ANY (ARRAY['loading','active','failed','superseded']));

CREATE FUNCTION public.icd10_release_begin_reload(p_release text, p_checksum text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r ref_icd10_releases; v_id text := p_release || '-verified';
BEGIN
  IF p_checksum !~ '^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'ICD10_CHECKSUM_REQUIRED'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('icd10_release'));
  SELECT * INTO r FROM ref_icd10_releases WHERE id = p_release AND status = 'active' AND checksum_kind = 'legacy-unverified';
  IF NOT FOUND OR EXISTS (SELECT 1 FROM ref_icd10_releases WHERE id = v_id AND status = 'active') THEN RETURN NULL; END IF;
  DELETE FROM ref_icd10_release_codes WHERE release_id = v_id;
  INSERT INTO ref_icd10_releases(id, effective_from, effective_until, source_url, checksum_sha256, expected_rows, expected_billable, replaces)
  VALUES (v_id, r.effective_from, r.effective_until, r.source_url, p_checksum, r.expected_rows, r.expected_billable, p_release)
  ON CONFLICT (id) DO UPDATE SET checksum_sha256 = excluded.checksum_sha256, status = 'loading', error_code = NULL, started_at = now(),
    processed_rows = 0, staged_path = NULL, lease_until = NULL, row_count = 0, activated_at = NULL;
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION public.icd10_release_activate(p_release text) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r ref_icd10_releases; o ref_icd10_releases; n integer; b integer;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('icd10_release'));
  SELECT * INTO r FROM ref_icd10_releases WHERE id = p_release FOR UPDATE;
  IF r.status <> 'loading' OR r.checksum_sha256 IS NULL THEN RAISE EXCEPTION 'ICD10_NOT_LOADING'; END IF;
  SELECT count(*), count(*) FILTER (WHERE billable) INTO n, b FROM ref_icd10_release_codes WHERE release_id = p_release;
  IF n <> r.expected_rows OR b <> r.expected_billable OR EXISTS (SELECT 1 FROM ref_icd10_release_codes WHERE release_id = p_release
     AND (code !~ '^[A-Z0-9]{3,7}$' OR description IS NULL OR length(trim(description)) = 0)) THEN RAISE EXCEPTION 'ICD10_RELEASE_INCOMPLETE'; END IF;
  IF r.replaces IS NOT NULL THEN
    SELECT * INTO o FROM ref_icd10_releases WHERE id = r.replaces FOR UPDATE;
    IF o.status <> 'active' OR o.effective_from <> r.effective_from OR o.effective_until IS DISTINCT FROM r.effective_until THEN RAISE EXCEPTION 'ICD10_REPLACED_CHANGED'; END IF;
  END IF;
  IF EXISTS (SELECT 1 FROM ref_icd10_releases WHERE status = 'active' AND id <> p_release AND id IS DISTINCT FROM r.replaces
     AND daterange(effective_from, effective_until, '[)') && daterange(r.effective_from, r.effective_until, '[)')) THEN RAISE EXCEPTION 'ICD10_PERIOD_OVERLAP'; END IF;
  IF r.replaces IS NOT NULL THEN UPDATE ref_icd10_releases SET status = 'superseded' WHERE id = r.replaces; END IF;
  UPDATE ref_icd10_releases SET status = 'active', row_count = n, activated_at = now(), error_code = NULL WHERE id = p_release;
  RETURN n;
END $$;

REVOKE ALL ON FUNCTION public.icd10_release_begin_reload(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.icd10_release_begin_reload(text, text) TO service_role;
REVOKE ALL ON FUNCTION public.icd10_release_activate(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.icd10_release_activate(text) TO service_role;