-- PROPOSAL ONLY. Not applied.
-- Restore the exact function definition captured live on 16 November 2026.
-- Does not undo reviews, findings, audit history or already-dispatched requests.
BEGIN;
SET LOCAL lock_timeout = '5s';
CREATE OR REPLACE FUNCTION public.audit_wake_worker()
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ BEGIN PERFORM public.upload_fail_overdue(); PERFORM public.audit_cancel_overdue(); PERFORM public.audit_recover_missing_queue(); IF EXISTS(SELECT 1 FROM pgmq.q_audit_jobs WHERE vt<=now()) OR EXISTS(SELECT 1 FROM ref_reload_runs WHERE status IN ('downloading','running')) OR EXISTS(SELECT 1 FROM ref_icd10_releases WHERE status='loading' AND staged_path IS NOT NULL) THEN PERFORM public.call_app_job('audit-worker'); RETURN true; END IF; RETURN false; END $function$;
COMMIT;