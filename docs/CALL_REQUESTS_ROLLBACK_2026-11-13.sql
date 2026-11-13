-- UNAPPLIED. Stop intake and queued booking sends; preserve request/audit/outbox history.
REVOKE EXECUTE ON FUNCTION public.call_request_submit(jsonb,uuid,uuid,text) FROM service_role;
UPDATE public.email_outbox SET status='skipped', error='CALL_REQUEST_ROLLED_BACK'
WHERE template='call_request_team' AND status IN ('pending','failed');
REVOKE SELECT ON public.call_requests FROM authenticated;
REVOKE UPDATE (status, updated_at) ON public.call_requests FROM authenticated;
COMMENT ON TABLE public.call_requests IS 'DEPRECATED: booking intake stopped; history retained';
-- Already in-flight/sent emails cannot be recalled. Disable flag and stop worker before undo.
REVOKE EXECUTE ON FUNCTION public.call_request_email_claim(bigint) FROM service_role;
REVOKE ALL ON TABLE public.call_requests, public.call_request_email_leases FROM PUBLIC, anon, authenticated, sandbox_exec;
