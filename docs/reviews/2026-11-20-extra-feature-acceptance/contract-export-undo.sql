-- PROPOSAL ONLY. First restore the code to contract_dashboard; access is removed, not history.
REVOKE ALL ON FUNCTION public.contract_export_dashboard(uuid) FROM PUBLIC, anon, authenticated, sandbox_exec, service_role;
