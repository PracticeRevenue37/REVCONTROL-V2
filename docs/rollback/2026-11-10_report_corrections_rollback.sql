-- Restore exact prior routines; withdrawal columns/history retained.
CREATE OR REPLACE FUNCTION public.admin_unpublish_report(p_report uuid, p_note text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare r record;
begin
  perform public.require_admin();
  if coalesce(trim(p_note), '') = '' then raise exception 'A change note is required'; end if;
  update reports set unpublished_at = now(), change_note = trim(p_note) where id = p_report and unpublished_at is null returning * into r;
  if r is null then raise exception 'Report not found or already unpublished'; end if;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), r.org_id, 'unpublish_report', 'reports', p_report);
end $function$;
CREATE OR REPLACE FUNCTION public.report_for_viewer(p_run uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare o uuid; r reports;
begin
  select org_id into o from audit_runs where id = p_run;
  if o is null or not (public.security_session_valid() and public.can_see_phi(o)) then raise exception 'Forbidden' using errcode = '42501'; end if;
  select * into r from reports where run_id = p_run and org_id = o and published_at is not null and unpublished_at is null order by version desc limit 1;
  if not found then return null; end if;
  return jsonb_build_object('id', r.id, 'version', r.version, 'template', to_jsonb(r)->>'template', 'change_note', r.change_note,
    'findings_updated', r.findings_updated, 'published_at', r.published_at, 'unpublished_at', r.unpublished_at,
    'payload', case when public.report_locked_for_caller(o) then public.report_free_view(r.payload) else r.payload end);
end $function$;
CREATE OR REPLACE FUNCTION public.report_version_history(p_run uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ DECLARE o uuid; result jsonb; lk boolean; BEGIN SELECT org_id INTO o FROM audit_runs WHERE id=p_run; IF o IS NULL OR NOT(public.security_session_valid() AND public.can_see_phi(o) AND public.feature_enabled('report_history',o)) THEN RAISE EXCEPTION 'Forbidden' USING errcode='42501'; END IF; IF public.run_hold_reason(p_run) IS NOT NULL THEN RETURN '[]'::jsonb; END IF; lk := public.report_locked_for_caller(o); SELECT coalesce(jsonb_agg(jsonb_build_object('id',r.id,'version',r.version,'change_note',r.change_note,'findings_updated',r.findings_updated,'published_at',r.published_at,'payload',CASE WHEN lk THEN public.report_free_view(r.payload) ELSE r.payload END,'template',to_jsonb(r)->>'template') ORDER BY version DESC),'[]'::jsonb) INTO result FROM reports r WHERE r.run_id=p_run AND r.org_id=o AND r.published_at IS NOT NULL AND r.hold_reason IS NULL AND (r.unpublished_at IS NULL OR r.superseded_at IS NOT NULL); INSERT INTO audit_log(actor_id,org_id,action,entity,entity_id) VALUES(auth.uid(),o,'view_report_history','audit_runs',p_run); RETURN result; END $function$;
DROP POLICY IF EXISTS reports_practice_released_versions ON public.reports;
DROP FUNCTION IF EXISTS public.report_release_visible(uuid);
