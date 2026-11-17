-- PROPOSAL ONLY. Not applied. Requires separate SQL approval.
-- Preserve maintenance, existing wake conditions, destination and permissions.
-- Pending Tier 2 work is eligible only when no recent visit holds the claim lease.
-- CREATE OR REPLACE keeps the current grants (postgres, service_role only); no new function.
BEGIN;
SET LOCAL lock_timeout = '5s';
CREATE OR REPLACE FUNCTION public.audit_wake_worker()
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  PERFORM public.upload_fail_overdue();
  PERFORM public.audit_cancel_overdue();
  PERFORM public.audit_recover_missing_queue();
  IF EXISTS(SELECT 1 FROM pgmq.q_audit_jobs WHERE vt<=now())
     OR EXISTS(SELECT 1 FROM ref_reload_runs WHERE status IN ('downloading','running'))
     OR EXISTS(SELECT 1 FROM ref_icd10_releases WHERE status='loading' AND staged_path IS NOT NULL)
     OR (
       EXISTS(
         SELECT 1 FROM sample_encounters e JOIN audit_runs r ON r.id=e.run_id
         WHERE r.tier=2 AND r.status='running' AND e.review_status='pending'
       )
       AND NOT EXISTS(
         SELECT 1 FROM sample_encounters e JOIN audit_runs r ON r.id=e.run_id
         WHERE r.tier=2 AND r.status='running' AND e.review_status='pending'
           AND e.ai_claimed_at>now()-interval '10 minutes'
       )
     ) THEN
    PERFORM public.call_app_job('audit-worker');
    RETURN true;
  END IF;
  RETURN false;
END
$function$;
COMMIT;