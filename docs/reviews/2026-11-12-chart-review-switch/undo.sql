CREATE OR REPLACE FUNCTION public.start_chart_review(p_run uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare run record; v_wait int;
begin
  select * into run from audit_runs where id = p_run;
  if run is null or not (public.is_org_owner(run.org_id) or public.is_admin()) then raise exception 'Audit not found'; end if;
  if run.tier <> 2 or run.status not in ('awaiting_notes', 'failed') then raise exception 'This audit is not waiting for chart notes'; end if;
  select count(*) into v_wait from sample_encounters where run_id = p_run and note_status = 'awaiting';
  if v_wait > 0 then raise exception '% encounter(s) still need a chart note or "note unavailable"', v_wait; end if;
  if exists (select 1 from audit_log where action like 'ops:ai_%:failed%' and at > now() - interval '1 hour') then
    raise exception 'AI review is unavailable right now — your notes are saved.';
  end if;
  if not exists (select 1 from audit_log where action = 'tier2_ai_preflight_ok' and entity_id = p_run and at > now() - interval '5 minutes') then
    raise exception 'AI review is unavailable right now — your notes are saved.';
  end if;
  update audit_runs set status = 'running' where id = p_run;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), run.org_id, 'start_chart_review', 'audit_runs', p_run);
  return (select count(*) from sample_encounters where run_id = p_run);
end $function$
;
CREATE OR REPLACE FUNCTION public.admin_save_feature_flag(p_flag text, p_enabled boolean, p_rollout integer, p_allow uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ BEGIN PERFORM public.security_require_step_up(); IF NOT(public.is_admin() AND public.internal_aal_ok()) THEN RAISE EXCEPTION 'Forbidden' USING errcode='42501'; END IF; IF cardinality(p_allow)>1000 OR EXISTS(SELECT 1 FROM unnest(p_allow) o WHERE NOT EXISTS(SELECT 1 FROM organizations WHERE id=o)) THEN RAISE EXCEPTION 'Invalid allow list'; END IF; INSERT INTO feature_flags(flag,enabled,rollout_percent,organization_allow_list) VALUES(p_flag,p_enabled,p_rollout,coalesce(p_allow,'{}')) ON CONFLICT(flag) DO UPDATE SET enabled=excluded.enabled,rollout_percent=excluded.rollout_percent,organization_allow_list=excluded.organization_allow_list,updated_at=now(); INSERT INTO audit_log(actor_id,action,entity) VALUES(auth.uid(),'feature_flag_saved','feature_flags'); END $function$
;

-- New reviewed wrapper was absent before; data-preserving safety undo keeps it inaccessible.
REVOKE ALL ON FUNCTION public.admin_save_feature_flag_reviewed(text,boolean,integer,uuid[],text) FROM PUBLIC,anon,authenticated,service_role;
COMMENT ON FUNCTION public.admin_save_feature_flag_reviewed(text,boolean,integer,uuid[],text) IS 'DEPRECATED: off-switch rollout undone; prior definition absent';
