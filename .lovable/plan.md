# Eight admin alerts — stopped at SQL review

No application code, database data/schema, schedules, email, AI, reports, ledger or publication changed. Real uploads were checked OFF. SQL is in `2026-11-13-admin-alerts.sql`; it is not installed and is outside migration folders.

## Why code-only cannot fully meet the request

The installed claim function allows reclaim after an hour. Server helpers pre-check a dated key, but this is not an atomic daily guarantee. Hourly email, immediate server alerts and SQL engine alerts also use different keys. The Control Center has no shared eight-alert feed. Actual QA entry time is not stored.

## Where each condition is raised today and proposed consolidation

| Condition | Current source | Required change |
|---|---|---|
| Failed audit run | SQL `audit_alert_engine_problem`; `admin_alerts_for_job`; health snapshot | Shared publisher keyed by run UUID; remove overlapping sends. Hourly failed-run reconciliation covers failed non-engine steps too. |
| Failed reference refresh, any dataset | `reference-worker.server.ts`; LEIE manual catch in `refresh-reference.server.ts`; SQL `ref_datasets` detector | Use a failed reload UUID, or hash(dataset + attempt/start) for loaders without reload rows; detect every registered loader failure, not just three dataset catches. |
| Overdue reference data | SQL `ref_due_status`; SQL alert detector; shared health rules | Per-dataset hash key, same publisher; reconcile every hourly run until resolved. |
| CRM sync failure | SQL alert detector, only after more than three failures/hour | Reconcile every failed `crm_sync_log` row, keyed by numeric row ID, even one failure. No request/response prose. |
| New exclusion match | SQL unresolved backlog detector | Detect newly inserted/transitioned uncleared possible or confirmed matches; key by check UUID, preserve clearance behavior. Reconcile rather than email all historical backlog on deployment. |
| QA item older than two business days | SQL detector using audit creation date | New `qa_entered_at` trigger; hourly calculation from actual queue entry, excluding weekends in UTC. Existing queue ages remain unknown, not invented. |
| Chart review AI unavailable | `chart-review.server.ts` alerts only on preflight pause | Raise after a visit becomes final `ai_failed`, keyed by encounter UUID; retries one/two must not raise it. Keep preflight outage alert distinct. |
| Email delivery failure | `send-email.server.ts` updates outbox; BAA failure has separate alert; health needs five samples | Raise on each failed ordinary outbox item using numeric ID; first failure qualifies. For failed admin-alert mail, use the original issue rather than create child alerts indefinitely. |

## Shared SQL proposal

All eight use a new immutable `(kind, issue_key, utc_day)` alert record, admin-only reads, service-only publisher, fixed patient-free wording, and one transactional outbox enqueue per admin. No patient/provider identifiers, names, chart text, email body, raw errors or dollar amounts become alert messages. Internal keys are omitted from the visible feed and email body.

SQL includes the shared table/publisher, real QA-entry timestamp and trigger, and consolidation of the SQL-side final engine-failure alert. **It is a foundation, not a completed rollout.** The subsequent code must stop the duplicate targeted hourly/health/immediate senders and explicitly supply/render the Control Center feed. Existing unrelated alert kinds remain unchanged. No new secret required.

## Meaning and limitations

- One issue = audit run, failed refresh attempt, overdue dataset, failed CRM row, new match, QA encounter, final unavailable encounter, or failed outbox item.
- At most one recorded alert and queued email per administrator/issue/UTC day. Successful exactly-once inbox delivery cannot be guaranteed by outbox uniqueness, particularly while the email service is failing.
- If an alert email fails, the same Control Center alert must remain visible with delivery-failed status; retry its existing outbox item, not generate nested alert mail. A second working email service is not configured by this proposal.
- Business days mean UTC weekdays, not an unprovided holiday calendar. Exact >2-day boundary and weekend behavior require synthetic tests before approval.
- No historical QA-entry backfill is proposed: run creation and coder-start times are not trustworthy substitutes. Historical new-match catch-up needs an explicit deployment cutoff, not a flood of backlog alerts.
- Existing `claim_ops_alert` stays unchanged for audit-chain verification and unrelated callers.
- Applied SQL emitter replacement requires preserving its exact definition/ACL for undo; capture at application time. Do not delete alert evidence on rollback.

## Tests

Existing safe local tests: `tests/alert-grouping.test.ts` (2) and `tests/observability.test.ts` (17): **19 passed, 0 failed**. They verify existing behavior only, not this proposal. The full suite was not run because application code was not changed.

Required new tests after approval: one concrete rule test for each of the eight conditions; concurrent same-issue claim; distinct issues same day; UTC midnight rollover; rollback when any recipient enqueue fails; fixed messages despite synthetic patient fields; QA exactly two vs more than two weekdays and weekends; chart attempts one/two vs terminal three; single CRM/email failure; cleared/repeated vs newly created match; all registered reference datasets; admin/practice/coder/sales/anon isolation matrix; no nested alert-email failures. End-to-end synthetic Control Center and outbox readback is required in the separate test setup, not live.

**Stopped:** no new implementation tests added or database tests run. Backup confirmation, separate SQL approval and disposable test environment are still required. Do not apply this SQL or publish just to try it.
## Exact proposed SQL — not applied

```sql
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
```
