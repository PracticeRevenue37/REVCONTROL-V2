REVOKE ALL ON public.ai_summary_calls FROM PUBLIC,anon,authenticated,service_role;
COMMENT ON TABLE public.ai_summary_calls IS 'DEPRECATED: Tier 1 writer reverted after summary regression tests failed; exact empty-table undo is pending migration permission. No usage has been recorded.';
