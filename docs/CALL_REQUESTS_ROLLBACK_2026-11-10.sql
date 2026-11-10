-- Undo for CALL_REQUESTS_PROPOSED_2026-11-10.sql. Stops intake and preserves request rows/outbound history.
-- Sent emails or CRM records cannot be recalled by database rollback.
REVOKE EXECUTE ON FUNCTION public.call_request_submit(jsonb,uuid,uuid,text) FROM service_role;
DROP TRIGGER call_requests_status_audit ON public.call_requests;
REVOKE SELECT, UPDATE ON public.call_requests FROM authenticated;
COMMENT ON TABLE public.call_requests IS 'DEPRECATED: call request intake rolled back; rows retained for audit history';