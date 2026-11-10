-- Approved report access and correction withdrawal; stored payloads unchanged.
-- Separate verified backup + SQL go required; existing engine/math untouched.
-- 1. Explicit withdrawal: superseded_at/unpublished_at alone are ambiguous.
ALTER TABLE public.reports ADD COLUMN withdrawn_at timestamptz;
ALTER TABLE public.reports ADD COLUMN withdrawn_reason text;
COMMENT ON COLUMN public.reports.withdrawn_at IS 'Explicit correction withdrawal; supersession alone is not withdrawal.';
-- Exact five correction-replaced versions listed before approval/application.
UPDATE public.reports r SET withdrawn_at=n.published_at,
 withdrawn_reason='Exclusion confirmation reversed'
FROM public.reports n
WHERE r.id IN ('90e68deb-7b0d-4b55-8ae9-d10888c3bcb9','af9b97fd-580a-4c66-9a44-34bf76a5475d','b0ab4abb-5e38-4f1e-ac30-d8b813382f9e','d6b240d5-e9f8-4557-ac51-fa3219c8896a','b5fe5d94-89d8-4ec4-99fd-e4fb65ddc1b3')
 AND n.run_id=r.run_id AND n.version=r.version+1
 AND r.change_note='Exclusion confirmed' AND n.change_note='Exclusion confirmation reversed'
 AND n.published_at IS NOT NULL;
CREATE OR REPLACE FUNCTION public.admin_unpublish_report(p_report uuid,p_note text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.reports;
BEGIN
 PERFORM public.security_require_step_up();
 PERFORM public.require_admin();
 IF coalesce(trim(p_note),'')='' THEN RAISE EXCEPTION 'A change note is required'; END IF;
 UPDATE public.reports SET withdrawn_at=now(),unpublished_at=coalesce(unpublished_at,now()),withdrawn_reason=trim(p_note)
 WHERE id=p_report AND withdrawn_at IS NULL RETURNING * INTO r;
 IF r.id IS NULL THEN RAISE EXCEPTION 'Report not found or already withdrawn'; END IF;
 INSERT INTO public.audit_log(actor_id,org_id,action,entity,entity_id)
 VALUES(auth.uid(),r.org_id,'unpublish_report','reports',p_report);
END $$;
-- Existing ACL retained by CREATE OR REPLACE.

-- 2. Additional restrictive read policy; does not widen existing policies.
-- run_hold_reason has no authenticated EXECUTE grant: use a narrow helper.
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
CREATE POLICY reports_practice_released_versions ON public.reports
AS RESTRICTIVE FOR SELECT TO authenticated
USING (NOT public.is_practice_user(org_id) OR public.report_release_visible(id));

-- 3. Latest report: no fallback to an older version after current withdrawal.
CREATE OR REPLACE FUNCTION public.report_for_viewer(p_run uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE o uuid; r public.reports;
BEGIN
 SELECT org_id INTO o FROM public.audit_runs WHERE id=p_run;
 IF o IS NULL OR NOT(public.security_session_valid() AND public.can_see_phi(o))
 THEN RAISE EXCEPTION 'Forbidden' USING errcode='42501'; END IF;
 IF public.run_hold_reason(p_run) IS NOT NULL THEN RETURN jsonb_build_object('status','correcting'); END IF;
 SELECT * INTO r FROM public.reports WHERE run_id=p_run AND org_id=o
 AND published_at IS NOT NULL ORDER BY version DESC LIMIT 1;
 IF r.id IS NULL THEN
  IF EXISTS(SELECT 1 FROM public.reports WHERE run_id=p_run AND hold_reason IS NOT NULL)
  THEN RETURN jsonb_build_object('status','correcting'); END IF;
  RETURN NULL;
 END IF;
 IF NOT public.report_release_visible(r.id) OR r.unpublished_at IS NOT NULL
 THEN RETURN jsonb_build_object('status','correcting'); END IF;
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

