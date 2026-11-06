-- Start review requires a passing server-side AI preflight for this run in the last 5 minutes (written only by the server with the service key).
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
end $function$;