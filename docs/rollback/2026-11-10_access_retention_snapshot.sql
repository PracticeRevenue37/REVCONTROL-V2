-- Read-only snapshot 10 November 2026. Re-capture immediately before approved application.

-- Restore definitions and exact role ACLs; keep purge paused.

CREATE OR REPLACE FUNCTION public.is_member(target_org uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (select 1 from profiles p where p.id = auth.uid() and p.org_id = target_org
                   and p.role in ('practice_owner','practice_member'))
      or (public.internal_aal_ok() and (
            exists (select 1 from org_assignments a where a.user_id = auth.uid() and a.org_id = target_org)
         or exists (select 1 from profiles p where p.id = auth.uid() and p.role = 'admin')
         or exists (select 1 from profiles p where p.id = auth.uid() and p.org_id = target_org)));
$function$;

REVOKE ALL ON FUNCTION public.is_member(target_org uuid) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.is_member(target_org uuid) TO authenticated;

GRANT EXECUTE ON FUNCTION public.is_member(target_org uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.can_see_phi(target_org uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select public.is_member(target_org)
     and coalesce(public.current_app_role() <> 'sales', false);
$function$;

REVOKE ALL ON FUNCTION public.can_see_phi(target_org uuid) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.can_see_phi(target_org uuid) TO authenticated;

GRANT EXECUTE ON FUNCTION public.can_see_phi(target_org uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.retention_due()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ SELECT o.id FROM organizations o WHERE NOT coalesce(o.is_internal,false) AND EXISTS(SELECT 1 FROM files f WHERE f.org_id=o.id) AND (SELECT max(r.published_at) FROM reports r WHERE r.org_id=o.id)<now()-make_interval(days=>get_setting('retention.days_after_release',180)::int) $function$;

REVOKE ALL ON FUNCTION public.retention_due() FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.retention_due() TO service_role;

CREATE OR REPLACE FUNCTION public.run_hold_reason(p_run uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_excl text; v_mon text;
begin
  select case when exists (select 1 from exclusion_checks where run_id = p_run and result in ('possible_match','confirmed_match')
                           and review_decision is null)
              then 'Exclusion list match waiting for admin review' end into v_excl;
  if exists (select 1 from audit_runs where id = p_run and monitoring_month is not null) then
    v_mon := public.monitoring_review_reason(p_run);
  end if;
  return nullif(concat_ws('; ', v_excl, v_mon), '');
end $function$;

REVOKE ALL ON FUNCTION public.run_hold_reason(p_run uuid) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.run_hold_reason(p_run uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.scrub_due_files()
 RETURNS TABLE(id uuid, org_id uuid, storage_path text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ SELECT f.id,f.org_id,f.storage_path FROM files f WHERE intake_purpose='pre_submission' AND f.created_at<now()-make_interval(days=>get_setting('retention.days_after_release',180)::integer) LIMIT 100 $function$;

REVOKE ALL ON FUNCTION public.scrub_due_files() FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.scrub_due_files() TO service_role;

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

REVOKE ALL ON FUNCTION public.report_for_viewer(p_run uuid) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.report_for_viewer(p_run uuid) TO authenticated;

GRANT EXECUTE ON FUNCTION public.report_for_viewer(p_run uuid) TO service_role;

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

REVOKE ALL ON FUNCTION public.admin_unpublish_report(p_report uuid, p_note text) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.admin_unpublish_report(p_report uuid, p_note text) TO authenticated;

GRANT EXECUTE ON FUNCTION public.admin_unpublish_report(p_report uuid, p_note text) TO service_role;

CREATE OR REPLACE FUNCTION public.report_version_history(p_run uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ DECLARE o uuid; result jsonb; lk boolean; BEGIN SELECT org_id INTO o FROM audit_runs WHERE id=p_run; IF o IS NULL OR NOT(public.security_session_valid() AND public.can_see_phi(o) AND public.feature_enabled('report_history',o)) THEN RAISE EXCEPTION 'Forbidden' USING errcode='42501'; END IF; IF public.run_hold_reason(p_run) IS NOT NULL THEN RETURN '[]'::jsonb; END IF; lk := public.report_locked_for_caller(o); SELECT coalesce(jsonb_agg(jsonb_build_object('id',r.id,'version',r.version,'change_note',r.change_note,'findings_updated',r.findings_updated,'published_at',r.published_at,'payload',CASE WHEN lk THEN public.report_free_view(r.payload) ELSE r.payload END,'template',to_jsonb(r)->>'template') ORDER BY version DESC),'[]'::jsonb) INTO result FROM reports r WHERE r.run_id=p_run AND r.org_id=o AND r.published_at IS NOT NULL AND r.hold_reason IS NULL AND (r.unpublished_at IS NULL OR r.superseded_at IS NOT NULL); INSERT INTO audit_log(actor_id,org_id,action,entity,entity_id) VALUES(auth.uid(),o,'view_report_history','audit_runs',p_run); RETURN result; END $function$;

REVOKE ALL ON FUNCTION public.report_version_history(p_run uuid) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.report_version_history(p_run uuid) TO authenticated;

GRANT EXECUTE ON FUNCTION public.report_version_history(p_run uuid) TO service_role;
