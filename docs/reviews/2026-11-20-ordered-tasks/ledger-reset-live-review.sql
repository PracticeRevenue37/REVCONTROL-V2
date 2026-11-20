-- BLOCKED REVIEW DRAFT, NOT APPLICATION-READY; no migration/data action authorized.
-- One transaction. Requires proposed snapshot schema/writer and a genuine admin step-up.
-- Required settings are reviewed application-time fingerprints, NOT invented constants.
BEGIN;
SELECT set_config('app.summit_reset_id',gen_random_uuid()::text,true);
DO $$
DECLARE o uuid:='5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd';
 r uuid:='0f97dcc0-5cfe-46bc-bf2c-06de8bb5227a';
 expected text:=nullif(current_setting('app.summit_before_hash',true),''); actual text;
BEGIN
 PERFORM public.require_admin();
 PERFORM public.security_require_step_up();
 PERFORM pg_advisory_xact_lock(hashtext('summit-ledger-reset'));
 LOCK TABLE public.recovery_ledger,public.recovery_events IN SHARE ROW EXCLUSIVE MODE;
 IF expected IS NULL THEN RAISE EXCEPTION 'SUMMIT_APPLICATION_CAPTURE_REQUIRED'; END IF;
 IF NOT EXISTS(SELECT 1 FROM organizations WHERE id=o AND is_test)
 OR EXISTS(SELECT 1 FROM engine_settings WHERE key='uploads.accept_real' AND value IS DISTINCT FROM 'false'::jsonb)
 THEN RAISE EXCEPTION 'SUMMIT_RESET_NOT_ALLOWED'; END IF;
 IF NOT EXISTS(SELECT 1 FROM reports rp JOIN audit_runs ar ON ar.id=rp.run_id
 WHERE ar.id=r AND ar.org_id=o AND rp.published_at IS NOT NULL AND rp.unpublished_at IS NULL)
 THEN RAISE EXCEPTION 'PUBLISHED_SOURCE_REQUIRED'; END IF;
 SELECT md5(coalesce((SELECT jsonb_agg(to_jsonb(l) ORDER BY id)::text FROM recovery_ledger l WHERE org_id=o),'[]')
 ||coalesce((SELECT jsonb_agg(to_jsonb(e) ORDER BY id)::text FROM recovery_events e WHERE org_id=o),'[]')) INTO actual;
 IF actual IS DISTINCT FROM expected THEN RAISE EXCEPTION 'SUMMIT_LIVE_STATE_CHANGED'; END IF;
 INSERT INTO summit_ledger_reset_snapshot(reset_id,org_id,source_kind,source_id,snapshot)
 SELECT current_setting('app.summit_reset_id')::uuid,o,'ledger',id::text,to_jsonb(l) FROM recovery_ledger l WHERE org_id=o;
 INSERT INTO summit_ledger_reset_snapshot(reset_id,org_id,source_kind,source_id,snapshot)
 SELECT current_setting('app.summit_reset_id')::uuid,o,'recovery_event',id::text,to_jsonb(e) FROM recovery_events e WHERE org_id=o;
 -- BLOCKER: prove financial delete guards, evidence retention and worked-state migration in isolated tests first.
 IF EXISTS (SELECT 1 FROM recovery_ledger WHERE org_id=o AND status<>'identified') THEN
  RAISE EXCEPTION 'WORKED_STATE_PRESERVATION_MAPPING_REQUIRED'; END IF;
 DELETE FROM recovery_events WHERE org_id=o;
 DELETE FROM recovery_ledger WHERE org_id=o;
 PERFORM public.recovery_sync_run(r);
 INSERT INTO audit_log(actor_id,org_id,action,entity,entity_id)
 VALUES(auth.uid(),o,'summit_ledger_reset_rebuild','summit_ledger_reset_snapshot',current_setting('app.summit_reset_id')::uuid);
END $$;
-- Read count/amount/category reconciliation and fingerprints; do not force 799 or a dollar total.
SELECT current_setting('app.summit_reset_id') AS reset_id,
 count(*) AS lines,sum(identified_amount) AS identified_amount FROM recovery_ledger
 WHERE org_id='5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd';
-- Rehearsal remains rolled back. Do not substitute COMMIT until all blockers pass and Fiza approves.
ROLLBACK;
