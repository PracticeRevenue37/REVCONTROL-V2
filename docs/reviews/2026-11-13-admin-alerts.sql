-- REVIEW ONLY. Not a migration; do not apply without a backup, separate approval
-- and successful isolated database tests. This is the shared foundation, not
-- the complete rollout: existing senders must be consolidated before activation.

CREATE TABLE public.ops_daily_alerts (
  kind text NOT NULL CHECK (kind IN (
    'failed_audit_run', 'reference_refresh_failed', 'reference_overdue',
    'crm_sync_failed', 'new_exclusion_match', 'qa_overdue',
    'chart_ai_unavailable', 'email_delivery_failed'
  )),
  -- Only opaque record identifiers or server-derived hashes; no caller prose.
  issue_key text NOT NULL CHECK (
    issue_key ~ '^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[0-9a-f]{64}|[0-9]{1,20})$'
  ),
  utc_day date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (kind, issue_key, utc_day)
);
GRANT SELECT ON public.ops_daily_alerts TO authenticated;
GRANT ALL ON public.ops_daily_alerts TO service_role;
ALTER TABLE public.ops_daily_alerts ENABLE ROW LEVEL SECURITY;
CREATE POLICY ops_daily_alerts_admin_read ON public.ops_daily_alerts
  FOR SELECT TO authenticated USING (public.is_admin());

CREATE FUNCTION public.publish_ops_daily_alert(p_kind text, p_issue_key text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_day date := (statement_timestamp() AT TIME ZONE 'UTC')::date;
  v_title text;
  v_message text;
  v_path text := '/admin';
  v_email text;
  v_inserted integer;
BEGIN
  v_title := CASE p_kind
    WHEN 'failed_audit_run' THEN 'Failed audit run'
    WHEN 'reference_refresh_failed' THEN 'Reference refresh failed'
    WHEN 'reference_overdue' THEN 'Reference data overdue'
    WHEN 'crm_sync_failed' THEN 'CRM sync failed'
    WHEN 'new_exclusion_match' THEN 'New exclusion match'
    WHEN 'qa_overdue' THEN 'QA review overdue'
    WHEN 'chart_ai_unavailable' THEN 'Chart review AI unavailable'
    WHEN 'email_delivery_failed' THEN 'Email delivery failed'
    ELSE NULL
  END;
  v_message := CASE p_kind
    WHEN 'failed_audit_run' THEN 'An audit run failed. Review the audit queue.'
    WHEN 'reference_refresh_failed' THEN 'A reference refresh failed. Review reference data status.'
    WHEN 'reference_overdue' THEN 'Reference data is overdue for refresh.'
    WHEN 'crm_sync_failed' THEN 'A CRM synchronization failed.'
    WHEN 'new_exclusion_match' THEN 'A new exclusion match requires staff review.'
    WHEN 'qa_overdue' THEN 'A QA item has waited more than two business days.'
    WHEN 'chart_ai_unavailable' THEN 'A chart review could not complete after its allowed attempts.'
    WHEN 'email_delivery_failed' THEN 'An application email could not be delivered.'
    ELSE NULL
  END;
  IF v_title IS NULL THEN RAISE EXCEPTION 'UNSUPPORTED_ALERT_KIND'; END IF;
  IF p_kind IN ('reference_refresh_failed', 'reference_overdue') THEN
    v_path := '/admin/reference';
  ELSIF p_kind = 'new_exclusion_match' THEN v_path := '/admin/exclusions';
  ELSIF p_kind = 'qa_overdue' THEN v_path := '/admin/qa';
  END IF;

  INSERT INTO public.ops_daily_alerts(kind, issue_key, utc_day)
    VALUES (p_kind, p_issue_key, v_day) ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS v_inserted = ROW_COUNT;
  IF v_inserted = 0 THEN RETURN false; END IF;

  -- Record + all queued emails commit together; any enqueue error rolls back
  -- the claim, so a later caller can retry without losing the alert.
  FOR v_email IN SELECT DISTINCT e FROM public.admin_emails() AS a(e)
    WHERE e IS NOT NULL
  LOOP
    PERFORM public.queue_email(
      '00000000-0000-0000-0000-000000000001'::uuid, 'admin_alert',
      jsonb_build_object('title', v_title, 'message', v_message, 'path', v_path),
      'ops-daily:' || p_kind || ':' || p_issue_key || ':' || v_day || ':' || v_email,
      v_email
    );
  END LOOP;
  INSERT INTO public.audit_log(action, entity)
    VALUES ('ops:alert:' || p_kind, 'ops');
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.publish_ops_daily_alert(text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.publish_ops_daily_alert(text, text) TO service_role;

-- There is no actual QA-entry timestamp today. Do not guess historical ages.
ALTER TABLE public.sample_encounters ADD COLUMN qa_entered_at timestamptz;
CREATE FUNCTION public.note_qa_entry() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.review_status IN ('ai_done', 'ai_failed') THEN
    IF TG_OP = 'INSERT' THEN
      NEW.qa_entered_at := statement_timestamp();
    ELSIF OLD.review_status NOT IN ('ai_done', 'ai_failed') THEN
      NEW.qa_entered_at := statement_timestamp();
    ELSE
      NEW.qa_entered_at := OLD.qa_entered_at;
    END IF;
  ELSE
    NEW.qa_entered_at := NULL;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.note_qa_entry() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER sample_encounters_note_qa_entry
  BEFORE INSERT OR UPDATE ON public.sample_encounters
  FOR EACH ROW EXECUTE FUNCTION public.note_qa_entry();

-- Consolidate the existing SQL-side final-failure email path, without altering
-- audit_close_failed_engine, retry limits, engine execution or audit math.
-- Retry notices are not failed-run alerts and are deliberately not emitted here.
CREATE OR REPLACE FUNCTION public.audit_alert_engine_problem(
  p_run uuid, p_engine text, p_final boolean
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF p_final THEN
    PERFORM public.publish_ops_daily_alert('failed_audit_run', p_run::text);
  END IF;
EXCEPTION WHEN OTHERS THEN
  -- A queue alert failure must not interrupt audit finalization; the hourly
  -- code reconciliation must retry publication for unclaimed failed runs.
  NULL;
END $$;

-- No data backfill, job invocation, feature activation or existing RLS changes.
-- Do not drop these objects as an undo after activation: retain alert evidence.
-- Deployment must restore the exact captured old emitter when undoing its change.