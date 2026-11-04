-- Recovery list also returns the won appeal amount so the screen can show "Partly recovered $X of $Y". Same body otherwise.
DROP FUNCTION public.recovery_list(uuid);
CREATE FUNCTION public.recovery_list(p_org uuid)
 RETURNS TABLE(id uuid, status text, kind text, engine text, category text, title text, claim_ref text, cpt text, payer text, identified_amount numeric, target_amount numeric, recovered_amount numeric, identified_at date, recovered_at date, check_number text, payment_date date, evidence_source text, owner text, notes text, run_id uuid, updated_at timestamp with time zone, won_amount numeric)
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
begin
  if p_org is null or not public.can_manage_actions(p_org) then raise exception 'Not allowed'; end if;
  return query
  select l.id, l.status, l.kind, l.engine, l.category, l.title,
    case when c.claim_number is null then null else '••' || right(c.claim_number, 4) end, cl.cpt, py.name,
    l.identified_amount, l.target_amount, l.recovered_amount, l.identified_at, l.recovered_at,
    l.evidence->>'check_number', (l.evidence->>'payment_date')::date, l.evidence->>'source', l.owner, l.notes, l.run_id, l.updated_at,
    (l.evidence->>'won_amount')::numeric
  from recovery_ledger l
  left join claim_lines cl on cl.id = l.claim_line_id
  left join claims c on c.id = cl.claim_id
  left join payers py on py.id = c.payer_id
  where l.org_id = p_org
  order by case l.status when 'won_awaiting_payment' then 0 when 'in_progress' then 0 when 'identified' then 1 else 2 end, l.identified_amount desc;
end $function$;
REVOKE ALL ON FUNCTION public.recovery_list(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.recovery_list(uuid) TO authenticated, service_role;