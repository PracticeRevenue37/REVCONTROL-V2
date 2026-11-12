REVOKE ALL ON FUNCTION public.log_report_view_once(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON TABLE public.report_view_receipts FROM PUBLIC,anon,authenticated;
COMMENT ON TABLE public.report_view_receipts IS 'DEPRECATED: 0140 catalog acceptance failed; receipt writer disabled pending reviewed exact schema undo. No application caller was changed.';
COMMENT ON FUNCTION public.log_report_view_once(uuid,uuid) IS 'DEPRECATED: disabled after 0140 catalog acceptance failed; do not use until reviewed replacement.';
