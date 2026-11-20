-- BLOCKED REVIEW ONLY. Capture all rows/events at application time; counts may change.
-- Updated historical amount guard to verified 46534.75, not 66534.75.
-- Rebuilt for CURRENT 817/$46,534.75 and TEN events, NOT old archive 817+3.
-- Needs application-time snapshot and approved post-change hash; no live row contents exported.
-- UNAPPLIED, reviewed undo procedure, transaction managed by the eventual execution tool.
-- First load the exact application-time pg_get_functiondef + ACL capture from docs/rollback/.
-- Never restore from migration 0041. The current review capture is NOT the application capture.
-- Set app.summit_reset_id to the saved snapshot UUID, and app.summit_undo_expected_hash
-- to the explicitly reviewed current ledger+events hash before this script executes.
DO $$
DECLARE o uuid:='5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd';
  reset uuid:=nullif(current_setting('app.summit_reset_id',true),'')::uuid;
  expected text:=nullif(current_setting('app.summit_undo_expected_hash',true),''); actual text;
BEGIN
  PERFORM public.require_admin(); PERFORM public.security_require_step_up();
  PERFORM pg_advisory_xact_lock(hashtext('summit-ledger-reset'));
  LOCK TABLE public.recovery_ledger,public.recovery_events IN SHARE ROW EXCLUSIVE MODE;
  IF reset IS NULL OR expected IS NULL OR NOT EXISTS(SELECT 1 FROM organizations WHERE id=o AND is_test)
    THEN RAISE EXCEPTION 'SUMMIT_UNDO_APPROVAL_REQUIRED'; END IF;
  IF (SELECT count(*) FROM summit_ledger_reset_snapshot WHERE reset_id=reset AND org_id=o AND source_kind='ledger')<>817
    OR (SELECT count(*) FROM summit_ledger_reset_snapshot WHERE reset_id=reset AND org_id=o AND source_kind='recovery_event')<>10
    OR (SELECT sum((snapshot->>'identified_amount')::numeric) FROM summit_ledger_reset_snapshot WHERE reset_id=reset AND org_id=o AND source_kind='ledger')<>46534.75
    THEN RAISE EXCEPTION 'SUMMIT_SNAPSHOT_MISMATCH'; END IF;
  SELECT md5(coalesce((SELECT jsonb_agg(to_jsonb(l) ORDER BY id)::text FROM recovery_ledger l WHERE org_id=o),'[]')
    ||coalesce((SELECT jsonb_agg(to_jsonb(e) ORDER BY id)::text FROM recovery_events e WHERE org_id=o),'[]')) INTO actual;
  IF actual IS DISTINCT FROM expected THEN RAISE EXCEPTION 'SUMMIT_CHANGED_SINCE_UNDO_REVIEW'; END IF;
  DELETE FROM recovery_events WHERE org_id=o;
  DELETE FROM recovery_ledger WHERE org_id=o;
  INSERT INTO recovery_ledger SELECT (jsonb_populate_record(NULL::public.recovery_ledger,snapshot)).*
    FROM summit_ledger_reset_snapshot WHERE reset_id=reset AND org_id=o AND source_kind='ledger';
  INSERT INTO recovery_events SELECT (jsonb_populate_record(NULL::public.recovery_events,snapshot)).*
    FROM summit_ledger_reset_snapshot WHERE reset_id=reset AND org_id=o AND source_kind='recovery_event';
  IF (SELECT count(*) FROM recovery_ledger WHERE org_id=o)<>817
    OR (SELECT sum(identified_amount) FROM recovery_ledger WHERE org_id=o)<>46534.75
    OR (SELECT count(*) FROM recovery_events WHERE org_id=o)<>10 THEN RAISE EXCEPTION 'SUMMIT_RESTORE_FAILED'; END IF;
  INSERT INTO audit_log(actor_id,org_id,action,entity,entity_id)
    VALUES(auth.uid(),o,'summit_ledger_restored','summit_ledger_reset_snapshot',reset);
END $$;
-- Preserve snapshot tables and the original historical archive. No other practice is touched.