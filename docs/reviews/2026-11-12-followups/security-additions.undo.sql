-- Review only. Restore security_session_valid and appeal_status_export with
-- security-live-definition-undo.sql in the same transaction; revert paired callers.
REVOKE ALL ON FUNCTION public.security_note_activity(),public.security_require_owner_mfa() FROM PUBLIC,anon,authenticated,service_role;
COMMENT ON TABLE public.security_session_activity IS 'DEPRECATED after idle rollback; retained, no client access';
-- Retain activity rows/append-only audit records; never reopen a revoked session.
