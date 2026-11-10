-- UNAPPLIED. Exact captured original routine; existing grants are retained.
-- Restoring this reintroduces the previous missing-step-up/activation risks;
-- keep creation paused in the UI if rollback is used.
CREATE OR REPLACE FUNCTION public.admin_create_prompt_version(p_task text, p_body text, p_model text, p_activate boolean)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
declare v_id uuid; v_ver int;
begin
  perform public.require_admin();
  select coalesce(max(version), 0) + 1 into v_ver from prompt_versions where task = p_task;
  if p_activate then update prompt_versions set is_active = false where task = p_task; end if;
  insert into prompt_versions (task, version, body, model, is_active, created_by)
  values (p_task, v_ver, p_body, p_model, p_activate, auth.uid()) returning id into v_id;
  insert into audit_log (actor_id, action, entity, entity_id) values (auth.uid(), 'create_prompt_version', 'prompt_versions', v_id);
  return v_id;
end $function$;