-- Tier 2 AI review runs in the background one visit at a time across all practices.
ALTER TABLE public.sample_encounters ADD COLUMN IF NOT EXISTS ai_claimed_at timestamptz;

CREATE OR REPLACE FUNCTION public.claim_next_chart_visit()
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE v_id uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('tier2_review_queue'));
  -- single-flight: another visit claimed in the last 10 minutes and not finished yet
  IF EXISTS (SELECT 1 FROM sample_encounters e JOIN audit_runs r ON r.id = e.run_id
             WHERE r.status = 'running' AND r.tier = 2 AND e.review_status = 'pending'
               AND e.ai_claimed_at > now() - interval '10 minutes') THEN RETURN NULL; END IF;
  SELECT e.id INTO v_id FROM sample_encounters e JOIN audit_runs r ON r.id = e.run_id
   WHERE r.status = 'running' AND r.tier = 2 AND e.review_status = 'pending'
   ORDER BY r.created_at, e.pick_rank NULLS LAST, e.id LIMIT 1;
  IF v_id IS NOT NULL THEN UPDATE sample_encounters SET ai_claimed_at = now() WHERE id = v_id; END IF;
  RETURN v_id;
END $function$;
REVOKE ALL ON FUNCTION public.claim_next_chart_visit() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_next_chart_visit() TO service_role;

-- runs whose visits are all done move to coder QA
CREATE OR REPLACE FUNCTION public.finish_chart_review_runs()
 RETURNS integer LANGUAGE sql SECURITY DEFINER SET search_path TO 'public' AS $function$
  WITH done AS (
    UPDATE audit_runs r SET status = 'qa_pending'
     WHERE r.tier = 2 AND r.status = 'running'
       AND NOT EXISTS (SELECT 1 FROM sample_encounters e WHERE e.run_id = r.id AND e.review_status = 'pending')
    RETURNING 1)
  SELECT count(*)::int FROM done
$function$;
REVOKE ALL ON FUNCTION public.finish_chart_review_runs() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finish_chart_review_runs() TO service_role;