SET LOCAL lock_timeout = '5s';

DO $$ BEGIN
  IF (SELECT value FROM public.engine_settings WHERE key = 'uploads.accept_real') IS DISTINCT FROM 'false'::jsonb THEN
    RAISE EXCEPTION 'REAL_UPLOADS_MUST_REMAIN_OFF';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.claims WHERE claim_number IS NOT NULL
    GROUP BY org_id, claim_number HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'DUPLICATE_ACTIVE_CLAIM_NUMBERS_EXIST';
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 1. Claim versioning columns + unique active claim per (org_id, claim_number)
-- ---------------------------------------------------------------------------
ALTER TABLE public.claims
  ADD COLUMN IF NOT EXISTS claim_frequency text NOT NULL DEFAULT '1',
  ADD COLUMN IF NOT EXISTS original_ref_number text,
  ADD COLUMN IF NOT EXISTS submitted_at text,
  ADD COLUMN IF NOT EXISTS version_number integer NOT NULL DEFAULT 1;

CREATE UNIQUE INDEX IF NOT EXISTS claims_org_claimno_uq
  ON public.claims (org_id, claim_number)
  WHERE claim_number IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.claim_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  claim_id uuid REFERENCES public.claims(id) ON DELETE SET NULL,
  claim_number text NOT NULL,
  version_number integer NOT NULL DEFAULT 1,
  status text NOT NULL CHECK (status IN ('superseded', 'voided')),
  claim_frequency text NOT NULL DEFAULT '1',
  original_ref_number text,
  dos date NOT NULL,
  pos text,
  provider_id uuid REFERENCES public.providers(id) ON DELETE SET NULL,
  payer_id uuid REFERENCES public.payers(id) ON DELETE SET NULL,
  patient_hash text,
  total_charge numeric(12,2) NOT NULL DEFAULT 0,
  claim_created date,
  submitted_at text,
  source_file_id uuid REFERENCES public.files(id) ON DELETE SET NULL,
  source_row integer,
  superseded_by_file_id uuid REFERENCES public.files(id) ON DELETE SET NULL,
  lines jsonb NOT NULL DEFAULT '[]'::jsonb,
  recorded_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS claim_versions_org_claim_idx
  ON public.claim_versions (org_id, claim_number, version_number DESC);
CREATE INDEX IF NOT EXISTS claim_versions_claim_id_idx
  ON public.claim_versions (claim_id);
CREATE INDEX IF NOT EXISTS claim_versions_source_file_idx
  ON public.claim_versions (source_file_id);
CREATE UNIQUE INDEX IF NOT EXISTS claim_versions_org_claim_file_row_uq
  ON public.claim_versions (org_id, claim_number, source_file_id, source_row)
  WHERE source_file_id IS NOT NULL AND source_row IS NOT NULL;

REVOKE ALL ON public.claim_versions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.claim_versions TO authenticated;
GRANT ALL ON public.claim_versions TO service_role;

ALTER TABLE public.claim_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.claim_versions FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS claim_versions_read ON public.claim_versions;
CREATE POLICY claim_versions_read
  ON public.claim_versions FOR SELECT TO authenticated
  USING (public.can_see_phi(org_id));

DROP POLICY IF EXISTS security_session_max ON public.claim_versions;
CREATE POLICY security_session_max
  ON public.claim_versions AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT public.security_session_valid()));

CREATE OR REPLACE FUNCTION public.delete_file(p_file_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE f record;
BEGIN
  PERFORM public.security_require_step_up();
  SELECT * INTO f FROM files WHERE id = p_file_id;
  IF f IS NULL OR NOT public.is_practice_user(f.org_id) THEN RAISE EXCEPTION 'File not found'; END IF;
  IF NOT (public.is_org_owner(f.org_id) OR public.is_admin()) THEN
    RAISE EXCEPTION 'Only the practice owner can delete files';
  END IF;
  CREATE TEMP TABLE IF NOT EXISTS _del_lines (id uuid) ON COMMIT DROP;
  TRUNCATE _del_lines;
  INSERT INTO _del_lines SELECT cl.id FROM claim_lines cl JOIN claims c ON c.id = cl.claim_id
   WHERE c.source_file_id = p_file_id
     AND NOT EXISTS (SELECT 1 FROM sample_encounters s WHERE s.claim_id = c.id);
  IF f.detected_type IN ('payment_detail', '835', 'charge_payment') THEN
    DELETE FROM denials WHERE claim_line_id IN (SELECT r.claim_line_id FROM remits r WHERE r.source_file_id = p_file_id);
    UPDATE claim_lines SET allowed = NULL, paid = NULL, carc = NULL, rarc = NULL
     WHERE id IN (SELECT r.claim_line_id FROM remits r WHERE r.source_file_id = p_file_id);
  END IF;
  DELETE FROM denials WHERE claim_line_id IN (SELECT id FROM _del_lines) OR source_file_id = p_file_id;
  DELETE FROM ar_snapshots WHERE source_file_id = p_file_id;
  DELETE FROM fee_schedules WHERE source_file_id = p_file_id;
  DELETE FROM staff_roster WHERE source_file_id = p_file_id;
  DELETE FROM remits WHERE source_file_id = p_file_id OR claim_line_id IN (SELECT id FROM _del_lines);
  UPDATE findings SET claim_line_id = NULL WHERE claim_line_id IN (SELECT id FROM _del_lines);
  DELETE FROM claim_versions WHERE source_file_id = p_file_id;
  DELETE FROM claims WHERE source_file_id = p_file_id AND NOT EXISTS
    (SELECT 1 FROM sample_encounters s WHERE s.claim_id = claims.id);
  DELETE FROM cpt_frequency WHERE source_file_id = p_file_id;
  DELETE FROM files WHERE id = p_file_id OR parent_file_id = p_file_id;
  INSERT INTO audit_log (actor_id, org_id, action, entity, entity_id) VALUES (auth.uid(), f.org_id, 'delete_file', 'files', p_file_id);
  RETURN f.storage_path;
END $function$;

-- ---------------------------------------------------------------------------
-- 2. CMS Clinical Laboratory Fee Schedule (ref_clfs) & Vaccine CPT (ref_vaccines)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ref_clfs (
  year integer NOT NULL DEFAULT 2026,
  code text NOT NULL,
  modifier text NOT NULL DEFAULT '',
  effective date,
  indicator text,
  rate numeric(12,2),
  short_desc text,
  version text,
  PRIMARY KEY (year, code, modifier)
);

CREATE INDEX IF NOT EXISTS ref_clfs_code_idx ON public.ref_clfs (code);

REVOKE ALL ON public.ref_clfs FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.ref_clfs TO service_role;

ALTER TABLE public.ref_clfs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ref_clfs FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS security_session_max ON public.ref_clfs;
CREATE POLICY security_session_max
  ON public.ref_clfs AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT public.security_session_valid()));

CREATE TABLE IF NOT EXISTS public.ref_vaccines (
  code text PRIMARY KEY,
  short_desc text,
  cvx_code text,
  source text,
  effective date,
  version text
);

REVOKE ALL ON public.ref_vaccines FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.ref_vaccines TO service_role;

ALTER TABLE public.ref_vaccines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ref_vaccines FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS security_session_max ON public.ref_vaccines;
CREATE POLICY security_session_max
  ON public.ref_vaccines AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT public.security_session_valid()));

INSERT INTO public.ref_datasets (dataset, version, row_count, loaded_at, status, error, source) VALUES
  ('clfs', 'CMS CLFS CY2026 Q4V1 (26CLABQ4)', 2243, now(), 'ok', NULL, 'CMS Clinical Laboratory Fee Schedule (quarterly)'),
  ('vaccines', 'CDC IIS CPT-CVX + CMS Vaccine Pricing 2026-2027', 153, now(), 'ok', NULL, 'CDC IIS CPT-CVX & CMS Part B Vaccine Pricing (annual)')
ON CONFLICT (dataset) DO UPDATE SET
  version = EXCLUDED.version,
  row_count = EXCLUDED.row_count,
  loaded_at = EXCLUDED.loaded_at,
  status = EXCLUDED.status,
  error = NULL,
  source = EXCLUDED.source;

CREATE OR REPLACE FUNCTION public.ref_next_due(p_dataset text, p_loaded timestamp with time zone)
RETURNS date
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public'
AS $function$
  SELECT CASE
    WHEN p_loaded IS NULL THEN NULL
    WHEN p_dataset = 'sam' THEN (p_loaded::date + 2)
    WHEN p_dataset = 'leie' THEN (date_trunc('month', p_loaded) + interval '1 month')::date
    WHEN p_dataset IN ('ncci_ptp','ncci_mue','carc_rarc','hcpcs','lcd','clfs') THEN (date_trunc('quarter', p_loaded) + interval '3 months')::date
    WHEN p_dataset = 'mpfs' THEN (date_trunc('year', p_loaded) + CASE WHEN extract(month FROM p_loaded) < 7 THEN interval '6 months' ELSE interval '12 months' END)::date
    WHEN p_dataset IN ('em_benchmarks','vaccines') THEN (date_trunc('year', p_loaded) + interval '1 year')::date
    WHEN p_dataset = 'icd10' THEN (date_trunc('year', p_loaded - interval '9 months') + interval '1 year 9 months')::date
    ELSE NULL END
$function$;

-- Update data_quality_issues unknown_cpt lookup only (locked audit engines untouched).
CREATE OR REPLACE FUNCTION public.data_quality_issues(p_org uuid)
RETURNS TABLE(line_id uuid, issue text, claim_ref text, dos date, code text, detail text)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE has_cpt_ref boolean := EXISTS (SELECT 1 FROM ref_mpfs LIMIT 1); has_icd_ref boolean := EXISTS (SELECT 1 FROM ref_icd10 LIMIT 1);
BEGIN
  IF NOT public.dq_can_read(p_org) THEN RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501'; END IF;
  RETURN QUERY
  WITH l AS MATERIALIZED (
    SELECT cl.id, cl.cpt, cl.icd10, cl.charge, cl.paid, cl.modifiers, cl.units, c.claim_number, c.dos, c.payer_id, c.provider_id, cl.claim_id, c.patient_hash, pr.npi AS rendering_npi
      FROM claim_lines cl JOIN claims c ON c.id = cl.claim_id LEFT JOIN providers pr ON pr.id = c.provider_id AND pr.org_id = c.org_id WHERE c.org_id = p_org
  ), mask AS MATERIALIZED (SELECT l.*, CASE WHEN l.claim_number IS NULL THEN '—' ELSE '••••' || right(l.claim_number, 4) END AS ref FROM l)
  SELECT m.id, 'missing_charge'::text, m.ref, m.dos, m.cpt, 'Billed amount is missing'::text FROM mask m WHERE m.charge IS NULL
  UNION ALL SELECT m.id, 'future_dos', m.ref, m.dos, m.cpt, 'Date of service is in the future' FROM mask m WHERE m.dos > current_date
  UNION ALL SELECT m.id, 'old_dos', m.ref, m.dos, m.cpt, 'Date of service is more than 3 years old' FROM mask m WHERE m.dos < current_date - interval '3 years'
  UNION ALL SELECT m.id, 'nonpositive_charge', m.ref, m.dos, m.cpt, 'Billed amount is zero or negative' FROM mask m WHERE m.charge IS NOT NULL AND m.charge <= 0
  UNION ALL SELECT m.id, 'paid_gt_billed', m.ref, m.dos, m.cpt, 'Paid amount is greater than billed' FROM mask m WHERE m.charge > 0 AND m.paid > m.charge
  UNION ALL SELECT m.id, 'unknown_cpt', m.ref, m.dos, m.cpt, 'CPT/HCPCS code not found in reference tables' FROM mask m
     WHERE has_cpt_ref
       AND NOT EXISTS (SELECT 1 FROM ref_hcpcs h WHERE h.code = upper(m.cpt))
       AND NOT EXISTS (SELECT 1 FROM ref_mpfs f WHERE f.cpt = upper(m.cpt))
       AND NOT EXISTS (SELECT 1 FROM ref_clfs l WHERE l.code = upper(m.cpt))
       AND NOT EXISTS (SELECT 1 FROM ref_vaccines v WHERE v.code = upper(m.cpt))
  UNION ALL SELECT m.id, 'unknown_icd10', m.ref, m.dos, x.code, 'ICD-10 code not found in reference tables' FROM mask m
     CROSS JOIN LATERAL unnest(m.icd10) AS x(code)
     WHERE has_icd_ref AND x.code IS NOT NULL AND btrim(x.code) <> '' AND NOT EXISTS (SELECT 1 FROM ref_icd10 i WHERE i.code = upper(replace(x.code, '.', '')))
  UNION ALL SELECT d.id, 'duplicate_line', d.ref, d.dos, d.cpt,
    'Same patient, date, code, modifiers and rendering NPI on different claims'
  FROM (
    SELECT n.*,
      dense_rank() OVER (PARTITION BY n.patient_hash, n.dos, n.cpt, n.modifier_key, n.rendering_npi ORDER BY n.claim_number, n.claim_id) AS claim_rank,
      row_number() OVER (PARTITION BY n.patient_hash, n.dos, n.cpt, n.modifier_key, n.rendering_npi, n.claim_id ORDER BY n.id) AS line_rank
    FROM (
      SELECT m.*, ARRAY(SELECT v FROM unnest(coalesce(m.modifiers, '{}'::text[])) u(v) ORDER BY v) AS modifier_key
      FROM mask m
      WHERE nullif(btrim(m.patient_hash), '') IS NOT NULL
        AND nullif(btrim(m.rendering_npi), '') IS NOT NULL
        AND NOT (coalesce(m.modifiers, '{}'::text[]) && ARRAY['76','77'])
    ) n
  ) d WHERE d.claim_rank > 1 AND d.line_rank = 1
  UNION ALL SELECT m.id, 'payer_unconfirmed', m.ref, m.dos, m.cpt, 'Payer name not yet matched to the standard list' FROM mask m
     JOIN payers p ON p.id = m.payer_id WHERE NOT p.standard_confirmed
  UNION ALL SELECT m.id, 'missing_provider', m.ref, m.dos, m.cpt, 'Rendering provider not matched' FROM mask m WHERE m.provider_id IS NULL;
END $function$;

INSERT INTO public.audit_log (action, entity)
VALUES ('claim_versions_and_clfs_vaccines_installed', 'ref_datasets');