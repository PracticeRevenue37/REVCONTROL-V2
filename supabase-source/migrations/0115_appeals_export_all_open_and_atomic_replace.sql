-- Appeals CSV: same rows as the Appeals workbench (every appeal, plus open appealable denials not started yet).
CREATE OR REPLACE FUNCTION public.appeal_status_export(p_org uuid)
 RETURNS TABLE(claim_ref text, payer text, carc text, category text, letter text, amount numeric, status text, appeal_deadline date, sent_at date, pending_at date, closed_at date, recovered_amount numeric, checklist_done text)
 LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
begin
  if p_org is null or not public.can_manage_actions(p_org) then raise exception 'Not allowed'; end if;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), p_org, 'export_appeal_statuses', 'organizations', p_org);
  return query
  select case when c.claim_number is null then null else '••' || right(c.claim_number, 4) end, coalesce(py.name, 'Unknown payer'), d.carc,
    coalesce(d.category, 'other'),
    case when d.category = 'eligibility' then null else coalesce(a.letter_category, appeal_letter_category(d.category)) end,
    coalesce(d.denied_amount, cl.charge), coalesce(a.status, 'not_started'), d.appeal_deadline, a.sent_at, a.pending_at,
    a.closed_at, a.recovered_amount,
    case when a.id is null then null else (select count(*) filter (where (e->>'done')::boolean) || ' of ' || count(*) from jsonb_array_elements(a.attachments) e) end
  from denials d join claim_lines cl on cl.id = d.claim_line_id join claims c on c.id = cl.claim_id
  left join payers py on py.id = d.payer_id
  left join appeals a on a.denial_id = d.id
  where d.org_id = p_org and (a.id is not null or ((appeal_letter_category(d.category) is not null or d.category = 'eligibility')
        and (d.appeal_deadline is null or d.appeal_deadline >= current_date)))
  order by d.appeal_deadline nulls last;
end $function$;

-- Upload Replace: removes every older same-name file in ONE transaction, only after the new file parsed cleanly.
-- Any failure rolls back all removals; storage objects are removed by the caller only after this commits.
CREATE OR REPLACE FUNCTION public.replace_uploaded_files(p_new uuid, p_old uuid[])
 RETURNS text[] LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare n record; o uuid; paths text[] := '{}';
begin
  select * into n from files where id = p_new;
  if n is null or not public.is_practice_user(n.org_id) then raise exception 'File not found'; end if;
  if n.status <> 'parsed' or coalesce((n.error->>'error_count')::int, 0) > 0 or n.error ? 'practice_mismatch' and (n.error->>'practice_mismatch') not in ('false','null')
     or jsonb_array_length(coalesce(n.error->'unmatched_providers', '[]'::jsonb)) > 0 then
    raise exception 'The replacement needs attention. Your previous file was kept.';
  end if;
  if p_old is null or cardinality(p_old) = 0 then raise exception 'Nothing to replace'; end if;
  foreach o in array p_old loop
    if o = p_new or not exists (select 1 from files where id = o and org_id = n.org_id) then raise exception 'File not found'; end if;
    paths := paths || public.delete_file(o);
  end loop;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), n.org_id, 'upload_replaced', 'files', p_new);
  return paths;
end $function$;
REVOKE ALL ON FUNCTION public.replace_uploaded_files(uuid, uuid[]) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.replace_uploaded_files(uuid, uuid[]) TO authenticated, service_role;