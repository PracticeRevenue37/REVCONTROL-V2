-- PROPOSAL ONLY: roll application callers back first; no evidence is deleted.
BEGIN;
SET LOCAL lock_timeout = '5s';
DROP TRIGGER IF EXISTS a_report_appendix_capture ON public.reports;
DROP FUNCTION IF EXISTS public.capture_report_appendix();
DROP FUNCTION IF EXISTS public.report_appendix_for_version(uuid,uuid,integer,text);
DROP FUNCTION IF EXISTS public.report_appendix_live_rows(uuid,uuid,text);
-- Keep frozen rows and their immutable-update trigger for forensic evidence.
-- The table remains RLS-enabled and inaccessible to all client roles.
REVOKE ALL ON public.report_appendix_snapshots FROM PUBLIC, anon, authenticated, sandbox_exec;
-- No report, finding, ledger, email, existing function, existing policy or flag is changed.
COMMIT;
