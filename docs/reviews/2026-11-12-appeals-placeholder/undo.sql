-- REVIEW ONLY: exact installed definition captured read-only; preserves existing function ACLs.
-- Undoes the proposed letter-first placeholder expression back to [A-Z_]+.
-- The original rule again rejects {{ICD10}}; the function body below is unchanged.
CREATE OR REPLACE FUNCTION public.appeal_save_letter(p_appeal uuid, p_text text, p_ai boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_org uuid;
begin
  select org_id into v_org from appeals where id = p_appeal;
  if v_org is null or not public.can_manage_actions(v_org) then raise exception 'Not allowed'; end if;
  if p_text is null or length(p_text) < 200 or length(p_text) > 8000 then raise exception 'Letter text is not valid'; end if;
  if regexp_replace(p_text, '\{\{[A-Z_]+\}\}', '', 'g') ~ '[0-9]' then raise exception 'Letter wording may not contain numbers'; end if;
  update appeals set letter_text = p_text, letter_ai = coalesce(p_ai, false), letter_checked_at = now(), updated_at = now() where id = p_appeal;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), v_org, 'appeal_letter_saved', 'appeals', p_appeal);
end $function$;