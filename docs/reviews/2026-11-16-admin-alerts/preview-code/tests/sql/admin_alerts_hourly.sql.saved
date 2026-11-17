-- Isolated synthetic acceptance only, run after fix.sql in a disposable test database.
-- No emails delivered: all outbox/claim fixtures and assertions roll back.
\set ON_ERROR_STOP 1
BEGIN;
SET LOCAL search_path=public;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM feature_flags WHERE flag='admin_alerts_extended' AND enabled) THEN RAISE EXCEPTION 'ISOLATED_ENABLED_FIXTURE_REQUIRED'; END IF;
 IF NOT EXISTS(SELECT 1 FROM organizations WHERE is_test AND public.feature_enabled('admin_alerts_extended',id)) THEN RAISE EXCEPTION 'ISOLATED_TEST_ORG_REQUIRED'; END IF;
 IF public.alert_weekday_seconds('2026-11-12 12:00Z','2026-11-16 12:00Z')<>172800 THEN RAISE EXCEPTION 'EXACT_TWO_BUSINESS_DAYS'; END IF;
 IF public.alert_weekday_seconds('2026-11-12 12:00Z','2026-11-16 12:00:01Z')<>172801 THEN RAISE EXCEPTION 'OVER_TWO_BUSINESS_DAYS'; END IF;
 IF public.alert_weekday_seconds('2026-11-14 00:00Z','2026-11-16 00:00Z')<>0 THEN RAISE EXCEPTION 'WEEKEND_EXCLUDED'; END IF;
END $$;
-- Fixture prerequisites are explicit, not silently skipped positive checks.
CREATE TEMP TABLE required_alerts(kind text PRIMARY KEY);
INSERT INTO required_alerts VALUES('failed_audit_run'),('reference_reload_failed'),('reference_overdue'),('crm_sync_failed'),('new_exclusion_match'),('qa_overdue'),('tier2_worker_inactive');
DO $$ DECLARE k text; r boolean; BEGIN
 FOR k IN SELECT kind FROM required_alerts LOOP
  IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(public.admin_alert_counts()) a WHERE a->>'kind'=k AND (a->>'count')::int>=1) THEN RAISE EXCEPTION 'MISSING_SYNTHETIC_ALERT_FIXTURE:%',k; END IF;
  DELETE FROM ops_alert_state WHERE kind='admin-hourly:'||k;
  IF NOT public.publish_admin_alert(k,1) THEN RAISE EXCEPTION 'FIRST_ALERT_NOT_QUEUED'; END IF;
  IF public.publish_admin_alert(k,2) THEN RAISE EXCEPTION 'TYPE_CAP_BYPASSED'; END IF;
  UPDATE ops_alert_state SET last_sent_at=now()-interval '59 minutes 59 seconds' WHERE kind='admin-hourly:'||k;
  IF public.publish_admin_alert(k,3) THEN RAISE EXCEPTION 'EARLY_RECLAIM'; END IF;
  UPDATE ops_alert_state SET last_sent_at=now()-interval '1 hour' WHERE kind='admin-hourly:'||k;
  IF NOT public.publish_admin_alert(k,4) THEN RAISE EXCEPTION 'EXACT_HOUR_RECLAIM'; END IF;
 END LOOP;
 IF EXISTS(SELECT 1 FROM email_outbox e WHERE e.dedupe_key LIKE 'admin-hourly:%' AND NOT EXISTS(
  SELECT 1 FROM profiles p JOIN auth.users u ON u.id=p.id WHERE u.email=e.to_email AND p.role='admin'
   AND p.org_id='00000000-0000-0000-0000-000000000001' AND p.deactivated_at IS NULL)) THEN RAISE EXCEPTION 'NON_INTERNAL_ADMIN_RECIPIENT'; END IF;
 IF EXISTS(SELECT 1 FROM email_outbox WHERE dedupe_key LIKE 'admin-hourly:%' AND data->>'message' !~ '^[0-9]+ item\(s\) require internal administrator review\.$') THEN RAISE EXCEPTION 'ALERT_MESSAGE_NOT_FIXED'; END IF;
END $$;
ROLLBACK;