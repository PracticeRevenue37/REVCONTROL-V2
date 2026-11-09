-- REVIEW ONLY. UNAPPLIED. Not a migration or cleanup authorization.
-- Fresh backup, explicit report-RLS-lock exception, separate SQL go and disposable CI required.
-- Proposal A: additive restriction, leaving existing policies unchanged.
CREATE OR REPLACE FUNCTION public.qa_current_published_report_id(p_run uuid)
RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE o uuid; result uuid;
BEGIN
 SELECT org_id INTO o FROM public.audit_runs WHERE id=p_run;
 IF o IS NULL OR NOT public.security_session_valid() OR NOT public.can_see_phi(o)
 THEN RETURN NULL; END IF;
 IF public.run_hold_reason(p_run) IS NOT NULL THEN RETURN NULL; END IF;
 SELECT id INTO result FROM public.reports WHERE run_id=p_run AND org_id=o
 AND published_at IS NOT NULL AND unpublished_at IS NULL AND hold_reason IS NULL
 ORDER BY version DESC LIMIT 1;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.qa_current_published_report_id(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.qa_current_published_report_id(uuid) TO authenticated,service_role;
CREATE POLICY reports_practice_current_version_only ON public.reports
AS RESTRICTIVE FOR SELECT TO authenticated
USING (NOT public.is_practice_user(org_id) OR id=public.qa_current_published_report_id(run_id));

-- Proposal B: retention default only. No purge invocation; existing organization eligibility retained.
CREATE OR REPLACE FUNCTION public.retention_due() RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT o.id FROM organizations o WHERE NOT coalesce(o.is_internal,false)
 AND EXISTS(SELECT 1 FROM files f WHERE f.org_id=o.id)
 AND (SELECT max(r.published_at) FROM reports r WHERE r.org_id=o.id)
 <now()-make_interval(days=>get_setting('retention.days_after_release',90)::int)
$$;
REVOKE ALL ON FUNCTION public.retention_due() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.retention_due() TO service_role;

-- Separately approved configuration/data transaction, NOT migration-tool SQL:
-- 1. Insert canonical engine_settings row retention.days_after_release=90 because it is absent.
-- 2. Preserve legacy prospect_days=90 until all consumers, including draft scrub retention, migrate.
-- 3. Append hash-chained maintenance event; never impersonate an admin.
-- Exact audited configuration SQL awaits review of draft-retention behavior and impending purges.
-- No ledger merging, payer deletion or organization flag update is included.