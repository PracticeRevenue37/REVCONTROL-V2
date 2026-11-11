-- Revert caller to its captured previous implementation BEFORE revoking this function.
REVOKE ALL ON FUNCTION public.log_report_view_once(uuid,uuid) FROM PUBLIC,anon,authenticated;
-- Retain receipts, table RLS, helper and hash-chained activity rows. No audit-row deletion.
