-- UNAPPLIED: required before the code-only switch can provide a complete manual-review start path.
-- No flag row is inserted. Absent chart_review_ai means ON in the planned code.
CREATE OR REPLACE FUNCTION public.admin_save_feature_flag_reviewed(p_flag text,p_enabled boolean,p_rollout integer,p_allow uuid[],p_reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE before_state jsonb; after_state jsonb;
BEGIN
  PERFORM public.security_require_step_up();
  IF NOT (public.is_admin() AND public.internal_aal_ok()) THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE='42501';
  END IF;
  IF p_reason IS NULL OR length(btrim(p_reason)) NOT BETWEEN 1 AND 500
     OR p_flag IS NULL OR p_flag !~ '^[a-z][a-z0-9_]{0,63}$'
     OR p_enabled IS NULL OR p_rollout IS NULL OR p_rollout NOT BETWEEN 0 AND 100 THEN
    RAISE EXCEPTION 'Invalid flag configuration' USING ERRCODE='22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('feature_flag:'||p_flag,0));
  SELECT jsonb_build_object('enabled',enabled,'rollout_percent',rollout_percent,'organization_allow_list',organization_allow_list)
    INTO before_state FROM public.feature_flags WHERE flag=p_flag;
  PERFORM public.admin_save_feature_flag(p_flag,p_enabled,p_rollout,p_allow);
  SELECT jsonb_build_object('enabled',enabled,'rollout_percent',rollout_percent,'organization_allow_list',organization_allow_list)
    INTO after_state FROM public.feature_flags WHERE flag=p_flag;
  INSERT INTO public.audit_log(actor_id,action,entity)
    VALUES(auth.uid(),'feature_flag_reviewed:'||p_flag||':'||jsonb_build_object('before',before_state,'after',after_state,'reason',btrim(p_reason))::text,'feature_flags');
END $function$;
REVOKE ALL ON FUNCTION public.admin_save_feature_flag_reviewed(text,boolean,integer,uuid[],text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.admin_save_feature_flag_reviewed(text,boolean,integer,uuid[],text) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.start_chart_review(p_run uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
declare run record; v_wait int; ai_on boolean := true;
begin
  select * into run from audit_runs where id = p_run;
  if run is null or not (public.is_org_owner(run.org_id) or public.is_admin()) then raise exception 'Audit not found'; end if;
  if run.tier <> 2 or run.status not in ('awaiting_notes', 'failed') then raise exception 'This audit is not waiting for chart notes'; end if;
  select count(*) into v_wait from sample_encounters where run_id = p_run and note_status = 'awaiting';
  if v_wait > 0 then raise exception '% encounter(s) still need a chart note or "note unavailable"', v_wait; end if;
  -- Global OFF skips AI-only readiness checks, never note, role, or run checks.
  select coalesce((select enabled from public.feature_flags where flag='chart_review_ai'),true) into ai_on;
  if ai_on then
    if exists (select 1 from audit_log where action like 'ops:ai_%:failed%' and at > now() - interval '1 hour') then
      raise exception 'AI review is unavailable right now — your notes are saved.';
    end if;
    if not exists (select 1 from audit_log where action = 'tier2_ai_preflight_ok' and entity_id = p_run and at > now() - interval '5 minutes') then
      raise exception 'AI review is unavailable right now — your notes are saved.';
    end if;
  end if;
  update audit_runs set status = 'running' where id = p_run;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), run.org_id, 'start_chart_review', 'audit_runs', p_run);
  return (select count(*) from sample_encounters where run_id = p_run);
end $function$;
