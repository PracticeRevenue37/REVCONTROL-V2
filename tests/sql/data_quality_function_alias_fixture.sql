-- Disposable localhost database only: reproduces the pre-fix ambiguous dos error.
CREATE TABLE IF NOT EXISTS ref_mpfs(cpt text); CREATE TABLE IF NOT EXISTS ref_icd10(code text); CREATE TABLE IF NOT EXISTS ref_hcpcs(code text); CREATE TABLE IF NOT EXISTS providers(id uuid,org_id uuid,npi text); CREATE TABLE IF NOT EXISTS payers(id uuid,standard_confirmed boolean); CREATE TABLE IF NOT EXISTS claims(id uuid,org_id uuid,claim_number text,dos date,payer_id uuid,provider_id uuid,patient_hash text); CREATE TABLE IF NOT EXISTS claim_lines(id uuid,claim_id uuid,cpt text,icd10 text[],charge numeric,paid numeric,modifiers text[],units numeric); CREATE OR REPLACE FUNCTION public.dq_can_read(uuid) RETURNS boolean LANGUAGE sql AS $$SELECT true$$;CREATE OR REPLACE FUNCTION public.data_quality_issues(p_org uuid)
RETURNS TABLE(line_id uuid, issue text, claim_ref text, dos date, code text, detail text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE has_cpt_ref boolean := EXISTS (SELECT 1 FROM ref_mpfs LIMIT 1); has_icd_ref boolean := EXISTS (SELECT 1 FROM ref_icd10 LIMIT 1);
BEGIN
  IF NOT public.dq_can_read(p_org) THEN RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501'; END IF;
  RETURN QUERY
  WITH l AS (
    SELECT cl.id, cl.cpt, cl.icd10, cl.charge, cl.paid, cl.modifiers, cl.units, c.claim_number, c.dos, c.payer_id, c.provider_id, cl.claim_id, c.patient_hash, pr.npi AS rendering_npi
      FROM claim_lines cl JOIN claims c ON c.id = cl.claim_id LEFT JOIN providers pr ON pr.id = c.provider_id AND pr.org_id = c.org_id WHERE c.org_id = p_org
  ), mask AS (SELECT l.*, CASE WHEN l.claim_number IS NULL THEN '—' ELSE '••••' || right(l.claim_number, 4) END AS ref FROM l)
  SELECT m.id, 'missing_charge'::text, m.ref, m.dos, m.cpt, 'Billed amount is missing'::text FROM mask m WHERE m.charge IS NULL
  UNION ALL SELECT m.id, 'future_dos', m.ref, m.dos, m.cpt, 'Date of service is in the future' FROM mask m WHERE m.dos > current_date
  UNION ALL SELECT m.id, 'old_dos', m.ref, m.dos, m.cpt, 'Date of service is more than 3 years old' FROM mask m WHERE m.dos < current_date - interval '3 years'
  UNION ALL SELECT m.id, 'nonpositive_charge', m.ref, m.dos, m.cpt, 'Billed amount is zero or negative' FROM mask m WHERE m.charge IS NOT NULL AND m.charge <= 0
  UNION ALL SELECT m.id, 'paid_gt_billed', m.ref, m.dos, m.cpt, 'Paid amount is greater than billed' FROM mask m WHERE m.charge > 0 AND m.paid > m.charge
  UNION ALL SELECT m.id, 'unknown_cpt', m.ref, m.dos, m.cpt, 'CPT/HCPCS code not found in reference tables' FROM mask m
     WHERE has_cpt_ref AND NOT EXISTS (SELECT 1 FROM ref_hcpcs h WHERE h.code = upper(m.cpt)) AND NOT EXISTS (SELECT 1 FROM ref_mpfs f WHERE f.cpt = upper(m.cpt))
  UNION ALL SELECT m.id, 'unknown_icd10', m.ref, m.dos, x.code, 'ICD-10 code not found in reference tables' FROM mask m
     CROSS JOIN LATERAL unnest(m.icd10) AS x(code)
     WHERE has_icd_ref AND x.code IS NOT NULL AND btrim(x.code) <> '' AND NOT EXISTS (SELECT 1 FROM ref_icd10 i WHERE i.code = upper(replace(x.code, '.', '')))
  UNION ALL SELECT d.id, 'duplicate_line', d.ref, d.dos, d.cpt,
    'Same patient, date, code, modifiers and rendering NPI on different claims'
  FROM (
    SELECT n.*,
      dense_rank() OVER (PARTITION BY patient_hash, dos, cpt, modifier_key, rendering_npi ORDER BY claim_number, claim_id) AS claim_rank,
      row_number() OVER (PARTITION BY patient_hash, dos, cpt, modifier_key, rendering_npi, claim_id ORDER BY id) AS line_rank
    FROM (
      SELECT m.*, ARRAY(SELECT v FROM unnest(coalesce(m.modifiers, '{}'::text[])) u(v) ORDER BY v) AS modifier_key
      FROM mask m
      WHERE nullif(btrim(patient_hash), '') IS NOT NULL
        AND nullif(btrim(rendering_npi), '') IS NOT NULL
        AND NOT (coalesce(modifiers, '{}'::text[]) && ARRAY['76','77'])
    ) n
  ) d WHERE d.claim_rank > 1 AND d.line_rank = 1
  UNION ALL SELECT m.id, 'payer_unconfirmed', m.ref, m.dos, m.cpt, 'Payer name not yet matched to the standard list' FROM mask m
     JOIN payers p ON p.id = m.payer_id WHERE NOT p.standard_confirmed
  UNION ALL SELECT m.id, 'missing_provider', m.ref, m.dos, m.cpt, 'Rendering provider not matched' FROM mask m WHERE m.provider_id IS NULL;
END $$;


-- Apply the DO alias repair from migration 0093 before the assertions below.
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
SELECT count(*) FROM public.data_quality_issues('00000000-0000-0000-0000-000000000001');INSERT INTO providers VALUES ('00000000-0000-0000-0000-000000000099','00000000-0000-0000-0000-000000000001','1111111111');
INSERT INTO claims SELECT md5('claim'||i)::uuid,'00000000-0000-0000-0000-000000000001','CLM'||i,current_date,NULL,'00000000-0000-0000-0000-000000000099','pair'||((i-1)/2) FROM generate_series(1,12)i;
INSERT INTO claim_lines SELECT md5('line'||i)::uuid,md5('claim'||i)::uuid,'99213','{}',100,80,'{}',1 FROM generate_series(1,12)i;
DO $$ DECLARE n bigint; BEGIN SELECT count(*) INTO n FROM data_quality_issues('00000000-0000-0000-0000-000000000001') WHERE issue='duplicate_line'; IF n<>6 THEN RAISE EXCEPTION 'expected six, got %',n; END IF; END $$;