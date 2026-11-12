-- REVIEW ONLY. This helper did not exist at capture. Undo retires it without touching data.
REVOKE ALL ON FUNCTION public.recovery_non_line_identity(uuid,text,text,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
COMMENT ON FUNCTION public.recovery_non_line_identity(uuid,text,text,uuid,text) IS 'DEPRECATED after rollback; no callers';
-- Before any sync change, recapture recovery_sync_run; restore exact live body/ACL on rollback.
-- Existing baseline is docs/reviews/2026-11-12-status/ledger-live-definition-undo.sql.
-- No merge/reset SQL claimed complete; preserve six events and provenance before integrating.
