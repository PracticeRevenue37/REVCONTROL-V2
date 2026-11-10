-- UNAPPLIED undo for only the standalone summary-test proposal.
-- Preserve any test evidence by revoking access; do not delete audit-chain history.
BEGIN;
REVOKE ALL ON FUNCTION public.record_summary_prompt_test(uuid,text,boolean,integer,integer) FROM service_role;
REVOKE ALL ON public.summary_prompt_tests FROM authenticated,service_role;
DROP POLICY summary_tests_admin_read ON public.summary_prompt_tests;
COMMENT ON TABLE public.summary_prompt_tests IS 'DEPRECATED: summary test recording rolled back; retained historical evidence, no browser access';
COMMIT;
-- Prior state had no table: this non-destructive rollback leaves an inaccessible
-- evidence table rather than erasing completed test records or audit history.