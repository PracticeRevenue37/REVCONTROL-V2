-- Reviewed rollback: disable the dispatcher, retain private history, start no jobs.
REVOKE ALL ON FUNCTION public.monitoring_dispatch_due() FROM PUBLIC,anon,authenticated,service_role,sandbox_exec;
COMMENT ON FUNCTION public.monitoring_dispatch_due() IS 'DEPRECATED after rollback; no callers';