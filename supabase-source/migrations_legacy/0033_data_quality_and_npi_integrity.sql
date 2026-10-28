-- 0033 Data quality checks and provider NPI integrity. No engine SQL or dollar logic changes.

-- ---------- Providers ----------
ALTER TABLE public.providers ADD COLUMN IF NOT EXISTS is_billing boolean NOT NULL DEFAULT true;

CREATE OR REPLACE FUNCTION public.npi_check_digit_ok(p text) RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path TO 'public' AS $$
DECLARE s text; total int := 0; d int; i int; dbl boolean := true;
BEGIN
  IF p IS NULL OR p !~ '^\d{10}$' THEN RETURN false; END IF;
  s := '80840' || substr(p, 1, 9);
  FOR i IN REVERSE length(s)..1 LOOP
    d := substr(s, i, 1)::int;
    IF dbl THEN d := d * 2; IF d > 9 THEN d := d - 9; END IF; END IF;
    total := total + d; dbl := NOT dbl;
  END LOOP;
  RETURN (10 - (total % 10)) % 10 = substr(p, 10, 1)::int;
END $$;

-- Known placeholder NPIs used by synthetic staging data. Accepted only when engine setting
-- 'providers.allow_test_npi' is true (set on staging by the seed; never on production).
CREATE OR REPLACE FUNCTION public.is_test_npi(p text) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT p IN ('0000000000','1111111111','2222222222','3333333333','1234567890','9999999999') $$;

CREATE OR REPLACE FUNCTION public.validate_provider() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE allow_test boolean;
BEGIN
  NEW.npi := nullif(btrim(NEW.npi), '');
  IF TG_OP = 'UPDATE' AND NEW.npi IS NOT DISTINCT FROM OLD.npi AND NEW.is_billing = OLD.is_billing
     AND coalesce(NEW.active, true) = coalesce(OLD.active, true) THEN RETURN NEW; END IF;
  IF NEW.is_billing AND coalesce(NEW.active, true) AND NEW.npi IS NULL THEN
    RAISE EXCEPTION 'An NPI is required for every billing provider' USING ERRCODE = '23514';
  END IF;
  IF NEW.npi IS NOT NULL AND NOT public.npi_check_digit_ok(NEW.npi) THEN
    allow_test := coalesce((SELECT value #>> '{}' FROM engine_settings WHERE key = 'providers.allow_test_npi'), 'false') = 'true';
    IF NOT (allow_test AND public.is_test_npi(NEW.npi)) THEN
      RAISE EXCEPTION 'Enter a valid 10-digit NPI (the check digit does not match)' USING ERRCODE = '23514';
    END IF;
  END IF;
  IF NEW.npi IS NOT NULL AND coalesce(NEW.active, true) AND EXISTS (
       SELECT 1 FROM providers p WHERE p.org_id = NEW.org_id AND p.npi = NEW.npi AND coalesce(p.active, true) AND p.id <> NEW.id) THEN
    RAISE EXCEPTION 'This NPI is already added' USING ERRCODE = '23505';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS validate_provider ON public.providers;
CREATE TRIGGER validate_provider BEFORE INSERT OR UPDATE ON public.providers FOR EACH ROW EXECUTE FUNCTION public.validate_provider();

-- Admin cleanup: list duplicate active providers (same NPI in one practice).
CREATE OR REPLACE FUNCTION public.admin_provider_duplicates()
RETURNS TABLE(org_id uuid, org_name text, npi text, provider_id uuid, full_name text, claim_count bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501'; END IF;
  RETURN QUERY
  SELECT p.org_id, o.name, p.npi, p.id, p.full_name, (SELECT count(*) FROM claims c WHERE c.provider_id = p.id)
    FROM providers p JOIN organizations o ON o.id = p.org_id
   WHERE p.npi IS NOT NULL AND coalesce(p.active, true)
     AND (p.org_id, p.npi) IN (SELECT q.org_id, q.npi FROM providers q WHERE q.npi IS NOT NULL AND coalesce(q.active, true) GROUP BY 1, 2 HAVING count(*) > 1)
   ORDER BY o.name, p.npi, p.full_name;
END $$;
REVOKE ALL ON FUNCTION public.admin_provider_duplicates() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_provider_duplicates() TO authenticated;

-- Admin merge: move every reference from p_remove to p_keep, deactivate p_remove, audit-log it.
CREATE OR REPLACE FUNCTION public.admin_merge_providers(p_keep uuid, p_remove uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE k providers; r providers; t record; moved bigint := 0; n bigint;
BEGIN
  PERFORM public.security_require_step_up();
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501'; END IF;
  IF p_keep = p_remove THEN RAISE EXCEPTION 'Choose two different providers'; END IF;
  SELECT * INTO k FROM providers WHERE id = p_keep FOR UPDATE;
  SELECT * INTO r FROM providers WHERE id = p_remove FOR UPDATE;
  IF k.id IS NULL OR r.id IS NULL OR k.org_id <> r.org_id THEN RAISE EXCEPTION 'Providers must belong to the same practice'; END IF;
  INSERT INTO provider_locations(provider_id, location_id) SELECT p_keep, location_id FROM provider_locations WHERE provider_id = p_remove ON CONFLICT DO NOTHING;
  DELETE FROM provider_locations WHERE provider_id = p_remove;
  FOR t IN SELECT c.table_name FROM information_schema.columns c JOIN information_schema.tables tb ON tb.table_schema = c.table_schema AND tb.table_name = c.table_name
            WHERE c.table_schema = 'public' AND c.column_name = 'provider_id' AND tb.table_type = 'BASE TABLE' AND c.table_name <> 'provider_locations' LOOP
    BEGIN
      EXECUTE format('UPDATE public.%I SET provider_id = $1 WHERE provider_id = $2', t.table_name) USING p_keep, p_remove;
      GET DIAGNOSTICS n = ROW_COUNT; moved := moved + n;
    EXCEPTION WHEN unique_violation THEN NULL; -- derived per-provider rows that already exist for the kept provider stay as they are
    END;
  END LOOP;
  UPDATE providers SET active = false, is_billing = false, npi = NULL,
         full_name = left(full_name || ' (merged)', 200) WHERE id = p_remove;
  INSERT INTO audit_log(actor_id, org_id, action, entity, entity_id) VALUES (auth.uid(), k.org_id, 'merge_provider:' || p_remove::text || '->' || p_keep::text || ':' || moved, 'providers', p_keep);
  RETURN jsonb_build_object('moved', moved);
END $$;
REVOKE ALL ON FUNCTION public.admin_merge_providers(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_merge_providers(uuid, uuid) TO authenticated;

-- ---------- Payer normalisation ----------
ALTER TABLE public.payers ADD COLUMN IF NOT EXISTS standard_name text;
ALTER TABLE public.payers ADD COLUMN IF NOT EXISTS standard_confirmed boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.confirm_payer_mapping(p_payer uuid, p_standard text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE o uuid;
BEGIN
  SELECT org_id INTO o FROM payers WHERE id = p_payer;
  IF o IS NULL OR NOT (public.is_org_owner(o) OR public.is_admin()) THEN RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501'; END IF;
  IF p_standard IS NULL OR length(btrim(p_standard)) NOT BETWEEN 2 AND 100 THEN RAISE EXCEPTION 'Choose a payer name'; END IF;
  UPDATE payers SET standard_name = btrim(p_standard), standard_confirmed = true WHERE id = p_payer;
  INSERT INTO audit_log(actor_id, org_id, action, entity, entity_id) VALUES (auth.uid(), o, 'confirm_payer_mapping', 'payers', p_payer);
END $$;
REVOKE ALL ON FUNCTION public.confirm_payer_mapping(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_payer_mapping(uuid, text) TO authenticated;

-- ---------- Data quality ----------
ALTER TABLE public.audit_runs ADD COLUMN IF NOT EXISTS data_quality jsonb;
CREATE INDEX IF NOT EXISTS ref_mpfs_cpt_idx ON public.ref_mpfs(cpt);

CREATE OR REPLACE FUNCTION public.dq_can_read(p_org uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT p_org = public.my_org_id() OR EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin','coder','sales')) OR auth.role() = 'service_role' $$;
REVOKE ALL ON FUNCTION public.dq_can_read(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dq_can_read(uuid) TO authenticated, service_role;

-- One row per (claim line, issue). Issue codes are fixed; no patient names, claim numbers masked.
CREATE OR REPLACE FUNCTION public.data_quality_issues(p_org uuid)
RETURNS TABLE(line_id uuid, issue text, claim_ref text, dos date, code text, detail text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE has_cpt_ref boolean := EXISTS (SELECT 1 FROM ref_mpfs LIMIT 1); has_icd_ref boolean := EXISTS (SELECT 1 FROM ref_icd10 LIMIT 1);
BEGIN
  IF NOT public.dq_can_read(p_org) THEN RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501'; END IF;
  RETURN QUERY
  WITH l AS (
    SELECT cl.id, cl.cpt, cl.icd10, cl.charge, cl.paid, cl.modifiers, cl.units, c.claim_number, c.dos, c.payer_id, c.provider_id
      FROM claim_lines cl JOIN claims c ON c.id = cl.claim_id WHERE c.org_id = p_org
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
  UNION ALL SELECT d.id, 'duplicate_line', d.ref, d.dos, d.cpt, 'Same claim, date, code, modifiers, units and charge appear more than once' FROM (
       SELECT m.*, row_number() OVER (PARTITION BY m.claim_number, m.dos, m.cpt, m.modifiers, m.units, m.charge ORDER BY m.id) AS rn FROM mask m) d WHERE d.rn > 1
  UNION ALL SELECT m.id, 'payer_unconfirmed', m.ref, m.dos, m.cpt, 'Payer name not yet matched to the standard list' FROM mask m
     JOIN payers p ON p.id = m.payer_id WHERE NOT p.standard_confirmed
  UNION ALL SELECT m.id, 'missing_provider', m.ref, m.dos, m.cpt, 'Rendering provider not matched' FROM mask m WHERE m.provider_id IS NULL;
END $$;
REVOKE ALL ON FUNCTION public.data_quality_issues(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.data_quality_issues(uuid) TO authenticated, service_role;

-- Summary: score = share of claim lines that passed every check. Blocking only when required data is missing.
CREATE OR REPLACE FUNCTION public.data_quality_report(p_org uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE total bigint; flagged bigint; issues jsonb; blocking text[] := '{}'; unmapped bigint; missing_charge bigint;
BEGIN
  IF NOT public.dq_can_read(p_org) THEN RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501'; END IF;
  SELECT count(*) INTO total FROM claim_lines cl JOIN claims c ON c.id = cl.claim_id WHERE c.org_id = p_org;
  WITH d AS (SELECT * FROM public.data_quality_issues(p_org))
  SELECT (SELECT count(DISTINCT line_id) FROM d WHERE issue <> 'payer_unconfirmed'), -- payer matching is a confirmation task, not a line error
         (SELECT count(*) FROM d WHERE issue = 'missing_charge'),
         (SELECT coalesce(jsonb_agg(jsonb_build_object('code', issue, 'count', n) ORDER BY n DESC), '[]'::jsonb)
            FROM (SELECT issue, count(*) n FROM d GROUP BY issue) s)
    INTO flagged, missing_charge, issues;
  SELECT count(*) INTO unmapped FROM files WHERE org_id = p_org AND status = 'needs_mapping';
  IF total = 0 THEN blocking := array_append(blocking, 'no_claim_lines'); END IF;
  IF unmapped > 0 THEN blocking := array_append(blocking, 'files_missing_columns'); END IF;
  IF missing_charge > 0 THEN blocking := array_append(blocking, 'missing_charge'); END IF;
  RETURN jsonb_build_object(
    'total_lines', total, 'passed_lines', total - flagged,
    'score', CASE WHEN total = 0 THEN 0 ELSE floor(100.0 * (total - flagged) / total)::int END,
    'blocking', cardinality(blocking) > 0, 'blocking_reasons', to_jsonb(blocking),
    'files_missing_columns', unmapped, 'issues', issues, 'checked_at', now());
END $$;
REVOKE ALL ON FUNCTION public.data_quality_report(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.data_quality_report(uuid) TO authenticated, service_role;

-- Snapshot onto a run once (called right after the run is created). Safe to call twice.
CREATE OR REPLACE FUNCTION public.record_run_data_quality(p_run uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE o uuid; existing jsonb; dq jsonb;
BEGIN
  SELECT org_id, data_quality INTO o, existing FROM audit_runs WHERE id = p_run;
  IF o IS NULL OR NOT public.dq_can_read(o) THEN RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501'; END IF;
  IF existing IS NOT NULL THEN RETURN existing; END IF;
  dq := public.data_quality_report(o);
  UPDATE audit_runs SET data_quality = dq WHERE id = p_run AND data_quality IS NULL;
  RETURN dq;
END $$;
REVOKE ALL ON FUNCTION public.record_run_data_quality(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_run_data_quality(uuid) TO authenticated, service_role;