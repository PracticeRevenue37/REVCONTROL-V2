-- REVIEW ONLY / UNAPPLIED. Groups 1–4 replace the old current-only proposal.
-- Separate verified backup + SQL go required; existing engine/math untouched.
-- 1. Explicit withdrawal: superseded_at/unpublished_at alone are ambiguous.
ALTER TABLE public.reports ADD COLUMN withdrawn_at timestamptz;
COMMENT ON COLUMN public.reports.withdrawn_at IS 'Explicit correction withdrawal; supersession alone is not withdrawal.';
-- Known existing withdrawals only. No report payload or dollar changes.
UPDATE public.reports SET withdrawn_at=unpublished_at
WHERE unpublished_at IS NOT NULL AND superseded_at IS NULL;
CREATE OR REPLACE FUNCTION public.admin_unpublish_report(p_report uuid,p_note text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.reports;
BEGIN
 PERFORM public.security_require_step_up();
 PERFORM public.require_admin();
 IF coalesce(trim(p_note),'')='' THEN RAISE EXCEPTION 'A change note is required'; END IF;
 UPDATE public.reports SET withdrawn_at=now(),unpublished_at=coalesce(unpublished_at,now()),change_note=trim(p_note)
 WHERE id=p_report AND withdrawn_at IS NULL RETURNING * INTO r;
 IF r.id IS NULL THEN RAISE EXCEPTION 'Report not found or already withdrawn'; END IF;
 INSERT INTO public.audit_log(actor_id,org_id,action,entity,entity_id)
 VALUES(auth.uid(),r.org_id,'unpublish_report','reports',p_report);
END $$;
-- Existing ACL retained by CREATE OR REPLACE.

-- 2. Additional restrictive read policy; does not widen existing policies.
CREATE POLICY reports_practice_released_versions ON public.reports
AS RESTRICTIVE FOR SELECT TO authenticated USING (
 NOT public.is_practice_user(org_id) OR (
   published_at IS NOT NULL AND withdrawn_at IS NULL AND hold_reason IS NULL
   AND (unpublished_at IS NULL OR superseded_at IS NOT NULL)
   AND public.run_hold_reason(run_id) IS NULL
 )
);
-- run_hold_reason currently has no authenticated EXECUTE grant. Do not grant
-- it broadly: policy evaluation must use a narrow SECURITY DEFINER helper.
CREATE FUNCTION public.report_release_visible(p_report uuid) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.reports;
BEGIN
 SELECT * INTO r FROM public.reports WHERE id=p_report;
 IF r.id IS NULL OR NOT public.security_session_valid() OR NOT public.can_see_phi(r.org_id)
 THEN RETURN false; END IF;
 RETURN r.published_at IS NOT NULL AND r.withdrawn_at IS NULL AND r.hold_reason IS NULL
 AND (r.unpublished_at IS NULL OR r.superseded_at IS NOT NULL)
 AND public.run_hold_reason(r.run_id) IS NULL;
END $$;
REVOKE ALL ON FUNCTION public.report_release_visible(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.report_release_visible(uuid) TO authenticated,service_role;
ALTER POLICY reports_practice_released_versions ON public.reports
USING (NOT public.is_practice_user(org_id) OR public.report_release_visible(id));

-- 3. Latest report: no fallback to an older version after current withdrawal.
CREATE OR REPLACE FUNCTION public.report_for_viewer(p_run uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE o uuid; r public.reports;
BEGIN
 SELECT org_id INTO o FROM public.audit_runs WHERE id=p_run;
 IF o IS NULL OR NOT(public.security_session_valid() AND public.can_see_phi(o))
 THEN RAISE EXCEPTION 'Forbidden' USING errcode='42501'; END IF;
 IF public.run_hold_reason(p_run) IS NOT NULL THEN RETURN NULL; END IF;
 SELECT * INTO r FROM public.reports WHERE run_id=p_run AND org_id=o
 AND published_at IS NOT NULL ORDER BY version DESC LIMIT 1;
 IF r.id IS NULL OR NOT public.report_release_visible(r.id) OR r.unpublished_at IS NOT NULL
 THEN RETURN NULL; END IF;
 RETURN jsonb_build_object('id',r.id,'version',r.version,'template',to_jsonb(r)->>'template',
 'change_note',r.change_note,'findings_updated',r.findings_updated,'published_at',r.published_at,
 'unpublished_at',r.unpublished_at,'payload',CASE WHEN public.report_locked_for_caller(o)
 THEN public.report_free_view(r.payload) ELSE r.payload END);
END $$;

-- 4. Superseded published history remains visible; withdrawn/held do not.
CREATE OR REPLACE FUNCTION public.report_version_history(p_run uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE o uuid; result jsonb; lk boolean;
BEGIN
 SELECT org_id INTO o FROM public.audit_runs WHERE id=p_run;
 IF o IS NULL OR NOT(public.security_session_valid() AND public.can_see_phi(o)
 AND public.feature_enabled('report_history',o)) THEN RAISE EXCEPTION 'Forbidden' USING errcode='42501'; END IF;
 IF public.run_hold_reason(p_run) IS NOT NULL THEN RETURN '[]'::jsonb; END IF;
 lk:=public.report_locked_for_caller(o);
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',r.id,'version',r.version,'change_note',r.change_note,
 'findings_updated',r.findings_updated,'published_at',r.published_at,'unpublished_at',r.unpublished_at,
 'payload',CASE WHEN lk THEN public.report_free_view(r.payload) ELSE r.payload END,
 'template',to_jsonb(r)->>'template') ORDER BY r.version DESC),'[]'::jsonb)
 INTO result FROM public.reports r WHERE r.run_id=p_run AND r.org_id=o AND public.report_release_visible(r.id);
 INSERT INTO public.audit_log(actor_id,org_id,action,entity,entity_id)
 VALUES(auth.uid(),o,'view_report_history','audit_runs',p_run);
 RETURN result;
END $$;

-- 5. Retention: clients/internal/TEST excluded; no report => last-upload clock.
CREATE OR REPLACE FUNCTION public.retention_due() RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT o.id FROM public.organizations o
 CROSS JOIN LATERAL(SELECT max(f.created_at) AS last_upload FROM public.files f WHERE f.org_id=o.id) f
 CROSS JOIN LATERAL(SELECT max(r.published_at) AS last_release FROM public.reports r WHERE r.org_id=o.id) r
 WHERE NOT coalesce(o.is_internal,false) AND NOT coalesce(o.is_client,false)
 AND NOT coalesce(o.is_test,false) AND o.phi_purged_at IS NULL AND f.last_upload IS NOT NULL
 AND coalesce(r.last_release,f.last_upload)<now()-make_interval(days=>public.get_setting('retention.days_after_release',90)::int)
 AND NOT EXISTS(SELECT 1 FROM public.audit_runs a WHERE a.org_id=o.id AND a.status IN ('queued','running','scoring','awaiting_notes','qa_pending'))
 AND NOT EXISTS(SELECT 1 FROM public.files x WHERE x.org_id=o.id AND x.status IN ('parsing','quarantined'))
$$;
REVOKE ALL ON FUNCTION public.retention_due() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.retention_due() TO service_role;

-- 6. Pre-submission file selection uses the same practice retention eligibility.
CREATE OR REPLACE FUNCTION public.scrub_due_files() RETURNS TABLE(id uuid,org_id uuid,storage_path text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT f.id,f.org_id,f.storage_path FROM public.files f
 WHERE f.intake_purpose='pre_submission' AND f.org_id IN (SELECT public.retention_due())
 AND f.created_at<now()-make_interval(days=>public.get_setting('retention.days_after_release',90)::int)
 ORDER BY f.created_at,f.id LIMIT 100
$$;
REVOKE ALL ON FUNCTION public.scrub_due_files() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.scrub_due_files() TO service_role;

-- 7. DATA transaction, separate from the DDL migration. Full SQL, not executed.
-- Verified maintenance purge hold must precede this setting, including deployed code.
DO $$ BEGIN
 PERFORM public.security_require_step_up();
 PERFORM public.require_admin();
 INSERT INTO public.engine_settings(key,value,updated_by,updated_at)
 VALUES('retention.days_after_release','90'::jsonb,auth.uid(),now())
 ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_by=excluded.updated_by,updated_at=excluded.updated_at;
 INSERT INTO public.audit_log(actor_id,action,entity)
 VALUES(auth.uid(),'update_setting:retention.days_after_release','engine_settings');
END $$;
-- No purge invocation. No financial table mutation. Legacy prospect_days retained.