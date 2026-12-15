-- NOT A MIGRATION: no journal row, nothing to mirror. One-time re-review of Willow Creek Dermatology (TEST), run ca156e39.
-- Run ONLY after both: (1) 0198 is applied, and (2) the app is published (the signature check runs in the published app;
-- this file cannot verify publishing). It queues the run's undecided visits for a fresh AI review, about one AI call per
-- visit. Their open AI findings are replaced by the new ones. Visits with any coder decision are left untouched.
BEGIN;
DO $rereview$
DECLARE v_run uuid := 'ca156e39-0521-4008-a27a-b92f8334924d'; v_n int;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM drizzle.__drizzle_migrations WHERE hash = '27bac5cbdbc2e1481df55299cda988ce09cd85f849f67f95b47675c60b276e12')
     OR md5(pg_get_functiondef('public.create_chart_findings(uuid, uuid)'::regprocedure)) IS DISTINCT FROM 'def16549038948d8df287d95450eb72a' THEN
    RAISE EXCEPTION 'STOP: apply 0198 first'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.audit_runs r JOIN public.organizations o ON o.id = r.org_id
                 WHERE r.id = v_run AND r.tier = 2 AND r.status = 'qa_pending' AND o.is_test AND o.name ILIKE 'Willow Creek%') THEN
    RAISE EXCEPTION 'STOP: the Willow Creek Test run is not waiting in QA'; END IF;
  UPDATE public.sample_encounters e SET review_status = 'pending', ai_claimed_at = NULL
   WHERE e.run_id = v_run AND e.review_status IN ('ai_done','ai_failed') AND e.note_status IS DISTINCT FROM 'unavailable'
     AND NOT EXISTS (SELECT 1 FROM public.findings f WHERE f.sample_encounter_id = e.id AND f.status <> 'open')
     AND NOT EXISTS (SELECT 1 FROM public.qa_reviews q JOIN public.findings f ON f.id = q.finding_id WHERE f.sample_encounter_id = e.id);
  GET DIAGNOSTICS v_n = ROW_COUNT;
  IF v_n = 0 THEN RAISE EXCEPTION 'STOP: no undecided visits to review again'; END IF;
  -- same state the existing "retry failed" action uses; the worker returns the run to QA when the visits are done
  UPDATE public.audit_runs SET status = 'running' WHERE id = v_run AND status = 'qa_pending';
  RAISE NOTICE '% visits queued for re-review', v_n;
END $rereview$;
COMMIT;
SELECT e.review_status, count(*) AS visits FROM public.sample_encounters e WHERE e.run_id = 'ca156e39-0521-4008-a27a-b92f8334924d' GROUP BY 1;
