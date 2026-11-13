-- PROPOSAL ONLY. Safe undo only BEFORE any retry has been claimed or saved.
-- Refuse after worker progress; never delete reviews, findings or audit history.
BEGIN;
DO $undo$
DECLARE
  v_run constant uuid := '2e95da86-0852-42d1-b39d-8e232a8d0e33';
  v_claims constant text[] := ARRAY[
    'CLM500131','CLM500214','CLM500334',
    'CLM500377','CLM500605','CLM501396'
  ];
  v_org uuid;
  v_ids uuid[];
  v_count integer;
  v_reset_at timestamptz;
  v_uploads jsonb;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('tier2_review_queue'));
  SELECT value INTO v_uploads FROM public.engine_settings
    WHERE key = 'uploads.accept_real' FOR UPDATE;
  IF v_uploads IS DISTINCT FROM 'false'::jsonb THEN
    RAISE EXCEPTION 'REAL_UPLOADS_NOT_OFF';
  END IF;
  SELECT r.org_id INTO v_org
    FROM public.audit_runs r JOIN public.organizations o ON o.id = r.org_id
    WHERE r.id = v_run AND r.tier = 2
      AND r.status = 'running' AND o.is_test IS TRUE
    FOR UPDATE OF r, o;
  IF NOT FOUND THEN RAISE EXCEPTION 'TEST_TIER2_RUNNING_REQUIRED'; END IF;

  SELECT max(at), count(*) INTO v_reset_at, v_count FROM public.audit_log
    WHERE entity_id = v_run AND action = 'tier2_synthetic_timeout_retry_reset:6';
  IF v_count <> 1 OR EXISTS (SELECT 1 FROM public.audit_log
    WHERE entity_id = v_run AND action = 'tier2_synthetic_timeout_retry_undo:6') THEN
    RAISE EXCEPTION 'ONE_UNREVERSED_RESET_REQUIRED';
  END IF;
  LOCK TABLE public.sample_encounters, public.ai_reviews IN SHARE ROW EXCLUSIVE MODE;
  SELECT array_agg(e.id ORDER BY e.id), count(*) INTO v_ids, v_count
    FROM public.sample_encounters e JOIN public.claims c ON c.id = e.claim_id
    WHERE e.run_id = v_run AND e.org_id = v_org AND c.org_id = v_org
      AND c.claim_number = ANY(v_claims) AND e.review_status = 'pending'
      AND (e.ai_claimed_at IS NULL OR e.ai_claimed_at < v_reset_at)
      AND (SELECT count(*) FROM public.ai_reviews a WHERE a.sample_encounter_id = e.id) = 1
      AND EXISTS (SELECT 1 FROM public.ai_reviews a
        WHERE a.sample_encounter_id = e.id AND a.org_id = v_org
          AND a.valid IS FALSE AND a.result->>'error' = 'TIMEOUT'
          AND a.created_at < v_reset_at);
  IF v_count <> 6 OR
    (SELECT count(DISTINCT c.claim_number) FROM public.sample_encounters e
      JOIN public.claims c ON c.id = e.claim_id WHERE e.id = ANY(v_ids)) <> 6 THEN
    RAISE EXCEPTION 'UNDO_REFUSED_WORKER_PROGRESS_OR_STATE_CHANGED';
  END IF;
  UPDATE public.sample_encounters SET review_status = 'ai_failed'
    WHERE run_id = v_run AND id = ANY(v_ids);
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 6 THEN RAISE EXCEPTION 'UNDO_ROW_COUNT_MISMATCH'; END IF;
  UPDATE public.audit_runs SET status = 'qa_pending' WHERE id = v_run;
  INSERT INTO public.audit_log (org_id, action, entity, entity_id)
    VALUES (v_org, 'tier2_synthetic_timeout_retry_undo:6', 'audit_runs', v_run);
END
$undo$;
COMMIT;