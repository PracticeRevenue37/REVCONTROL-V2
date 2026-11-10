-- Restores the captured routine without changing any saved setting or activity history.
CREATE OR REPLACE FUNCTION public.admin_set_setting(p_key text, p_value jsonb)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
begin PERFORM public.security_require_step_up();
  perform public.require_admin();
  update engine_settings set value = p_value, updated_by = auth.uid(), updated_at = now() where key = p_key;
  if not found then raise exception 'Unknown setting %', p_key; end if;
  insert into audit_log (actor_id, action, entity) values (auth.uid(), 'update_setting:' || p_key, 'engine_settings');
end $function$;
-- Captured ACL: postgres, authenticated, service_role EXECUTE; no PUBLIC/anon EXECUTE.