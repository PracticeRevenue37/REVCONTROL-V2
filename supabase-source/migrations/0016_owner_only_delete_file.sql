CREATE OR REPLACE FUNCTION public.delete_file(p_file_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare f record;
begin
  select * into f from files where id = p_file_id;
  if f is null or not public.is_practice_user(f.org_id) then raise exception 'File not found'; end if;
  if not (public.is_org_owner(f.org_id) or public.is_admin()) then
    raise exception 'Only the practice owner can delete files';
  end if;
  create temp table if not exists _del_lines (id uuid) on commit drop;
  truncate _del_lines;
  insert into _del_lines select cl.id from claim_lines cl join claims c on c.id = cl.claim_id
   where c.source_file_id = p_file_id
     and not exists (select 1 from sample_encounters s where s.claim_id = c.id);
  if f.detected_type in ('payment_detail', '835') then
    delete from denials where claim_line_id in (select r.claim_line_id from remits r where r.source_file_id = p_file_id);
    update claim_lines set allowed = null, paid = null, carc = null, rarc = null
     where id in (select r.claim_line_id from remits r where r.source_file_id = p_file_id);
  end if;
  delete from denials where claim_line_id in (select id from _del_lines) or source_file_id = p_file_id;
  delete from ar_snapshots where source_file_id = p_file_id;
  delete from fee_schedules where source_file_id = p_file_id;
  delete from staff_roster where source_file_id = p_file_id;
  delete from remits where source_file_id = p_file_id or claim_line_id in (select id from _del_lines);
  update findings set claim_line_id = null where claim_line_id in (select id from _del_lines);
  delete from claims where source_file_id = p_file_id and not exists
    (select 1 from sample_encounters s where s.claim_id = claims.id);
  delete from cpt_frequency where source_file_id = p_file_id;
  delete from files where id = p_file_id or parent_file_id = p_file_id;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), f.org_id, 'delete_file', 'files', p_file_id);
  return f.storage_path;
end $function$;