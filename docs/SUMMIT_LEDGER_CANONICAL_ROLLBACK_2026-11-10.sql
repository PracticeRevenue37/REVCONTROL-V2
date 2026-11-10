-- Rollback for SUMMIT_LEDGER_CANONICAL_PROPOSED_2026-11-10.sql
-- 1) Restore Summit rows exactly as snapshotted (one transaction):
BEGIN;
DELETE FROM public.recovery_events WHERE org_id = '5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd';
DELETE FROM public.recovery_ledger WHERE org_id = '5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd';
INSERT INTO public.recovery_ledger SELECT (jsonb_populate_record(null::public.recovery_ledger, snapshot)).* FROM public.summit_ledger_reset_snapshot WHERE source_kind = 'ledger';
INSERT INTO public.recovery_events SELECT (jsonb_populate_record(null::public.recovery_events, snapshot)).* FROM public.summit_ledger_reset_snapshot WHERE source_kind = 'recovery_event';
-- expect 817 / 46534.75 / 4
SELECT count(*), sum(identified_amount) FROM public.recovery_ledger WHERE org_id = '5ff58da2-ad2f-47fa-8be4-bbeafa46c0fd';
COMMIT;
-- 2) Function: re-create recovery_sync_run from supabase-source/migrations/0041_recovery_ledger.sql (live text, "on conflict do nothing"), then:
DROP FUNCTION public.recovery_canonical_key(text, text, text, text, text, int);
-- Keep summit_ledger_reset_snapshot until you approve dropping it.
