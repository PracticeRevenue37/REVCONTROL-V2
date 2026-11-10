-- UNAPPLIED: review with rollback, backup and disposable acceptance before SQL go.
-- Separate latest-state archive preserves the original 817+3 archive byte-for-byte.
CREATE TABLE public.summit_ledger_reset_snapshot (
  reset_id uuid NOT NULL,
  org_id uuid NOT NULL CHECK(org_id='5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd'),
  source_kind text NOT NULL CHECK(source_kind IN ('ledger','recovery_event')),
  source_id text NOT NULL,
  snapshot jsonb NOT NULL,
  archived_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(reset_id,source_kind,source_id)
);
GRANT ALL ON public.summit_ledger_reset_snapshot TO service_role;
ALTER TABLE public.summit_ledger_reset_snapshot ENABLE ROW LEVEL SECURITY;
-- No client policies: latest financial snapshots are service-only.
CREATE FUNCTION public.admin_reset_summit_ledger() RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE o uuid:='5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd'; reset uuid:=gen_random_uuid();
BEGIN
  PERFORM public.require_admin();
  PERFORM public.security_require_step_up();
  PERFORM pg_advisory_xact_lock(hashtext('summit-ledger-reset'));
  IF NOT EXISTS(SELECT 1 FROM organizations WHERE id=o AND is_test)
    OR (SELECT count(*) FROM ledger_archive_20261110 WHERE org_id=o AND source_kind='ledger')<>817
    OR (SELECT count(*) FROM ledger_archive_20261110 WHERE org_id=o AND source_kind='recovery_event')<>3 THEN
    RAISE EXCEPTION 'SUMMIT_ARCHIVE_MISMATCH';
  END IF;
  LOCK TABLE recovery_ledger,recovery_events IN SHARE ROW EXCLUSIVE MODE;
  IF (SELECT count(*) FROM recovery_ledger WHERE org_id=o)<>817
    OR (SELECT coalesce(sum(identified_amount),0) FROM recovery_ledger WHERE org_id=o)<>46534.75
    OR (SELECT count(*) FROM recovery_events WHERE org_id=o)<>4 THEN
    RAISE EXCEPTION 'SUMMIT_LIVE_STATE_CHANGED';
  END IF;
  INSERT INTO summit_ledger_reset_snapshot(reset_id,org_id,source_kind,source_id,snapshot)
    SELECT reset,o,'ledger',id::text,to_jsonb(l) FROM recovery_ledger l WHERE org_id=o;
  INSERT INTO summit_ledger_reset_snapshot(reset_id,org_id,source_kind,source_id,snapshot)
    SELECT reset,o,'recovery_event',id::text,to_jsonb(e) FROM recovery_events e WHERE org_id=o;
  DELETE FROM recovery_events WHERE org_id=o;
  DELETE FROM recovery_ledger WHERE org_id=o;
  IF EXISTS(SELECT 1 FROM recovery_ledger WHERE org_id=o) OR EXISTS(SELECT 1 FROM recovery_events WHERE org_id=o) THEN
    RAISE EXCEPTION 'SUMMIT_RESET_INCOMPLETE';
  END IF;
  INSERT INTO audit_log(actor_id,org_id,action,entity,entity_id)
    VALUES(auth.uid(),o,'summit_ledger_reset','summit_ledger_reset_snapshot',reset);
  RETURN reset;
END $$;
REVOKE ALL ON FUNCTION public.admin_reset_summit_ledger() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_reset_summit_ledger() TO authenticated;
-- Do not execute yet: canonical upsert and publication guard are not included/accepted.