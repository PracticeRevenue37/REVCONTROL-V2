-- UNAPPLIED additive rollback function; restores only the latest snapshot, never stale 817+3 state.
CREATE FUNCTION public.admin_restore_summit_ledger(p_reset uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE o uuid:='5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd';
BEGIN
  PERFORM public.require_admin();
  PERFORM public.security_require_step_up();
  PERFORM pg_advisory_xact_lock(hashtext('summit-ledger-reset'));
  LOCK TABLE recovery_ledger,recovery_events IN SHARE ROW EXCLUSIVE MODE;
  IF EXISTS(SELECT 1 FROM recovery_ledger WHERE org_id=o) OR EXISTS(SELECT 1 FROM recovery_events WHERE org_id=o)
    OR (SELECT count(*) FROM summit_ledger_reset_snapshot WHERE reset_id=p_reset AND source_kind='ledger' AND org_id=o)<>817
    OR (SELECT count(*) FROM summit_ledger_reset_snapshot WHERE reset_id=p_reset AND source_kind='recovery_event' AND org_id=o)<>4 THEN
    RAISE EXCEPTION 'SUMMIT_RESTORE_STATE_MISMATCH';
  END IF;
  INSERT INTO recovery_ledger SELECT (jsonb_populate_record(NULL::public.recovery_ledger,snapshot)).*
    FROM summit_ledger_reset_snapshot WHERE reset_id=p_reset AND org_id=o AND source_kind='ledger';
  INSERT INTO recovery_events SELECT (jsonb_populate_record(NULL::public.recovery_events,snapshot)).*
    FROM summit_ledger_reset_snapshot WHERE reset_id=p_reset AND org_id=o AND source_kind='recovery_event';
  INSERT INTO audit_log(actor_id,org_id,action,entity,entity_id)
    VALUES(auth.uid(),o,'summit_ledger_restored','summit_ledger_reset_snapshot',p_reset);
END $$;
REVOKE ALL ON FUNCTION public.admin_restore_summit_ledger(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_restore_summit_ledger(uuid) TO authenticated;