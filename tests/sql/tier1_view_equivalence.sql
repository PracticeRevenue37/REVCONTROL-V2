-- PROPOSAL ONLY: disposable localhost PostgreSQL, never the live database.
-- Requires faithful current schema/functions/references and synthetic golden inputs.
-- Run only after the comparison SQL is reviewed. Each arm rolls back its writes.
BEGIN ISOLATION LEVEL REPEATABLE READ;
SET LOCAL statement_timeout = '60s';
SET LOCAL lock_timeout = '2s';
DO $test$
DECLARE
  r uuid := 'bc08a712-9183-4ae1-8e41-dc501b31c0d6';
  e text; signature text; arm integer; result jsonb;
  old_result jsonb; new_result jsonb;
  paths text[] := ARRAY[
    'engine_ar(uuid)','engine_denials(uuid)','engine_ncci(uuid)',
    'engine_underpayment(uuid)','engine_underpayment_legacy(uuid)',
    'engine_em_distribution(uuid)','engine_modifiers(uuid)',
    'engine_icd10(uuid)','engine_hygiene(uuid)','engine_specialty(uuid)',
    'engine_exclusion(uuid)','engine_enrollment(uuid)','engine_workflow(uuid)',
    'contract_apply_underpayment(uuid)',
    'line_expected_allowed(uuid,uuid,text,numeric,numeric)'];
BEGIN
  IF inet_server_port() IS DISTINCT FROM 55439 THEN
    RAISE EXCEPTION 'DISPOSABLE_LOCAL_DATABASE_REQUIRED';
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public.audit_runs a JOIN public.organizations o ON o.id=a.org_id
                WHERE a.id=r AND a.tier=1 AND o.is_test)
     OR EXISTS(SELECT 1 FROM public.reports WHERE run_id=r AND published_at IS NOT NULL)
     OR EXISTS(SELECT 1 FROM public.summit_demo_batches WHERE removed_at IS NULL) THEN
    RAISE EXCEPTION 'UNPUBLISHED_GOLDEN_TEST_RUN_WITHOUT_DEMO_REQUIRED';
  END IF;
  FOREACH e IN ARRAY ARRAY['denials','ar','ncci','underpayment','em_distribution',
    'modifiers','icd10','hygiene','specialty','exclusion','enrollment','workflow'] LOOP
    FOR arm IN 1..2 LOOP
      BEGIN
        IF arm=2 THEN
          FOREACH signature IN ARRAY paths LOOP
            EXECUTE format('ALTER FUNCTION %s SET search_path TO public',
                           ('public.'||signature)::regprocedure);
          END LOOP;
        END IF;
        PERFORM public.run_engine(r,e);
        IF NOT EXISTS(SELECT 1 FROM public.engine_jobs
                      WHERE run_id=r AND engine=e AND status IN('done','skipped')) THEN
          RAISE EXCEPTION 'ENGINE_COMPARISON_FAILED';
        END IF;
        SELECT jsonb_build_object(
          'job',(SELECT jsonb_build_object('status',status,'metrics',metrics,'refs',ref_versions)
                 FROM public.engine_jobs WHERE run_id=r AND engine=e),
          'findings',(SELECT coalesce(jsonb_agg(v ORDER BY v),'[]'::jsonb) FROM
            (SELECT to_jsonb(f)-ARRAY['id','created_at'] v FROM public.findings f
             WHERE run_id=r AND engine=e) s),
          'exclusions',(SELECT coalesce(jsonb_agg(v ORDER BY v),'[]'::jsonb) FROM
            (SELECT to_jsonb(c)-ARRAY['id','checked_at'] v FROM public.exclusion_checks c
             WHERE run_id=r) s),
          'contracts',(SELECT coalesce(jsonb_agg(v ORDER BY v),'[]'::jsonb) FROM
            (SELECT to_jsonb(c)-'id' v FROM public.contract_line_calculations c
             WHERE run_id=r) s),
          'provider_scores',(SELECT coalesce(jsonb_agg(to_jsonb(p) ORDER BY p.id),'[]'::jsonb)
                             FROM public.provider_scores p WHERE run_id=r)
        ) INTO result;
        RAISE EXCEPTION USING ERRCODE='PZ001',MESSAGE='ROLLBACK_TEST_ARM';
      EXCEPTION WHEN SQLSTATE 'PZ001' THEN NULL;
      END;
      IF arm=1 THEN old_result:=result; ELSE new_result:=result; END IF;
    END LOOP;
    -- Only equality is emitted: do not print findings or patient fields.
    RAISE NOTICE '% | current captured | base captured | identical=%',e,old_result=new_result;
  END LOOP;
END $test$;
ROLLBACK;