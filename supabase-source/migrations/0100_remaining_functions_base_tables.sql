-- Same approved change as 0096 for the four remaining readers of the retired demo-isolation layer
-- (inputs proven identical with no demo batches; demo builder locked). Logic unchanged.
ALTER FUNCTION public.line_expected_allowed(uuid, uuid, text, numeric, numeric) SET search_path = public;
ALTER FUNCTION public.build_report_payload(uuid) SET search_path = public;
ALTER FUNCTION public.start_audit() SET search_path = public;
ALTER FUNCTION public.contract_apply_underpayment(uuid) SET search_path = public;