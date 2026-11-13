-- REVIEW ONLY. Remove/publish hourly hook FIRST. No deletion of runs/queue/history.
REVOKE ALL ON FUNCTION public.monitoring_dispatch_due() FROM PUBLIC,anon,authenticated,service_role;
COMMENT ON FUNCTION public.monitoring_dispatch_due() IS 'DEPRECATED after rollback; no callers';
-- Keep month history server-only for evidence. Exact DROP is separate approval if required.
-- Restore old managed route and schedule through supported tools, never both dispatch paths active.
