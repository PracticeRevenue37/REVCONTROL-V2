REVOKE ALL ON TABLE public.report_view_receipts FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.report_view_receipts TO service_role;
REVOKE ALL ON FUNCTION public.log_report_view_once(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.log_report_view_once(uuid,uuid) TO authenticated;
COMMENT ON TABLE public.report_view_receipts IS 'Private per-actor report visit receipts; only the verified function records views.';
COMMENT ON FUNCTION public.log_report_view_once(uuid,uuid) IS 'Records one authorized report view per actor, visit and report without changing historical audit rows.';
