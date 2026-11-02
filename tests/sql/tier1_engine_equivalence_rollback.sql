-- Tier 1 engine equivalence: demo-isolation view (current) vs base tables (proposed).
-- Test practice only (Summit TEST, synthetic data), golden run 4ad15d8a. Nothing is kept:
-- each arm runs inside its own sub-block that is rolled back (SQLSTATE EQ001), and the whole
-- block ends with RAISE so the outer transaction is rolled back too. The result is the error text.
-- Arm B switches the engine's search_path to public for that sub-block only (rolled back);
-- engine bodies, rules and dollar math are never edited.
DO $$
DECLARE
  v_run uuid := '4ad15d8a-fe7d-4a18-bf81-c22f36f96203';
  v_org uuid := '5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd';
  v_engines text[] := array['enrollment','hygiene','ar','exclusion','icd10','underpayment','em_distribution','specialty','workflow','ncci','denials','modifiers'];
  e text; t0 timestamptz; res jsonb := '{}';
  m_a jsonb; f_a jsonb; ms_a int; err_a text;
  m_b jsonb; f_b jsonb; ms_b int; err_b text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM audit_runs r JOIN organizations o ON o.id = r.org_id
                 WHERE r.id = v_run AND r.org_id = v_org AND o.is_test AND r.status = 'failed') THEN
    RAISE EXCEPTION 'EQ_GUARD: run must be the failed Test-practice golden run';
  END IF;
  IF EXISTS (SELECT 1 FROM summit_demo_batches WHERE removed_at IS NULL) THEN
    RAISE EXCEPTION 'EQ_GUARD: active demo batch present';
  END IF;
  FOREACH e IN ARRAY v_engines LOOP
    m_a := null; f_a := null; err_a := null; m_b := null; f_b := null; err_b := null;
    -- Arm A: current engine as deployed (search_path audit_inputs, public)
    BEGIN
      DELETE FROM findings WHERE run_id = v_run AND engine = e;
      t0 := clock_timestamp();
      EXECUTE format('select public.engine_%s($1)', e) INTO m_a USING v_run;
      ms_a := round(extract(epoch FROM clock_timestamp() - t0) * 1000);
      SELECT coalesce(jsonb_agg(j ORDER BY j::text), '[]') INTO f_a
        FROM (SELECT to_jsonb(f) - 'id' - 'created_at' AS j FROM findings f WHERE run_id = v_run AND engine = e) s;
      RAISE EXCEPTION USING ERRCODE = 'EQ001';
    EXCEPTION WHEN SQLSTATE 'EQ001' THEN NULL;
              WHEN OTHERS THEN err_a := SQLSTATE; ms_a := round(extract(epoch FROM clock_timestamp() - t0) * 1000);
    END;
    -- Arm B: same engine body reading base tables (search_path public), rolled back
    BEGIN
      EXECUTE format('alter function public.engine_%s(uuid) set search_path = public', e);
      DELETE FROM findings WHERE run_id = v_run AND engine = e;
      t0 := clock_timestamp();
      EXECUTE format('select public.engine_%s($1)', e) INTO m_b USING v_run;
      ms_b := round(extract(epoch FROM clock_timestamp() - t0) * 1000);
      SELECT coalesce(jsonb_agg(j ORDER BY j::text), '[]') INTO f_b
        FROM (SELECT to_jsonb(f) - 'id' - 'created_at' AS j FROM findings f WHERE run_id = v_run AND engine = e) s;
      RAISE EXCEPTION USING ERRCODE = 'EQ001';
    EXCEPTION WHEN SQLSTATE 'EQ001' THEN NULL;
              WHEN OTHERS THEN err_b := SQLSTATE; ms_b := round(extract(epoch FROM clock_timestamp() - t0) * 1000);
    END;
    res := res || jsonb_build_object(e, jsonb_build_object(
      'current_ms', ms_a, 'new_ms', ms_b, 'current_err', err_a, 'new_err', err_b,
      'current_findings', jsonb_array_length(coalesce(f_a, '[]')), 'new_findings', jsonb_array_length(coalesce(f_b, '[]')),
      'current_dollars', (SELECT sum((x->>'dollar_impact')::numeric) FROM jsonb_array_elements(coalesce(f_a, '[]')) x),
      'new_dollars', (SELECT sum((x->>'dollar_impact')::numeric) FROM jsonb_array_elements(coalesce(f_b, '[]')) x),
      'metrics_md5_current', md5(m_a::text), 'metrics_md5_new', md5(m_b::text),
      'findings_md5_current', md5(f_a::text), 'findings_md5_new', md5(f_b::text),
      'identical', err_a IS NULL AND err_b IS NULL AND m_a IS NOT DISTINCT FROM m_b AND f_a IS NOT DISTINCT FROM f_b));
  END LOOP;
  RAISE EXCEPTION 'EQ_RESULT %', res;   -- rolls back everything
END $$;
