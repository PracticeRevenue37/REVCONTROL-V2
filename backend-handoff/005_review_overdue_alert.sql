-- Item 9: in-review runs are in the QA queue; alert admins when a review is over 1 business day old.
CREATE OR REPLACE FUNCTION public.business_days_since(p timestamptz) RETURNS int LANGUAGE sql IMMUTABLE AS $$
  SELECT count(*)::int FROM generate_series(p::date + 1, now()::date, interval '1 day') d WHERE extract(isodow FROM d) < 6 $$;
CREATE OR REPLACE FUNCTION public.alert_overdue_reviews() RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n int := 0; r record;
BEGIN
  FOR r IN SELECT id, org_id FROM audit_runs WHERE status IN ('qa_pending','awaiting_notes')
      AND business_days_since(COALESCE(finished_at, started_at, created_at)) > 1 LOOP
    PERFORM queue_email(r.org_id, 'admin_review_overdue', jsonb_build_object('run_id', r.id), 'review_overdue:' || r.id, NULL);
    n := n + 1;
  END LOOP;
  RETURN n;
END $$;
-- Schedule daily from the existing daily-jobs function; admin_alerts() should also count these runs.
-- queue_email dedupe key prevents repeat emails for the same run.
