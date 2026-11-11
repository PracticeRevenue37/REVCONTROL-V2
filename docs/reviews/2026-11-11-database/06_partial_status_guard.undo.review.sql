-- First stop partial-run publication/retry paths and deploy compatible rollback.
DROP TRIGGER IF EXISTS audit_run_partial_guard ON public.audit_runs;
CREATE OR REPLACE FUNCTION public.run_hold_reason(p_run uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$;

-- Retain enum label and existing partial statuses; do not relabel them complete.
-- Retain helper and append-only log. Historical repair needs separately reviewed IDs/snapshots.
