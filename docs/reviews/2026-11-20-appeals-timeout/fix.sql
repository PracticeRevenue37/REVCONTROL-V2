-- PROPOSAL ONLY. NOT APPLIED. Formulas, masking and access checks unchanged.
DO $review$
BEGIN
 IF md5(pg_get_functiondef('public.appeal_workbench(uuid)'::regprocedure)) IS DISTINCT FROM 'b9f120c2e235cc96bf94ac3f3e2a8e59' THEN RAISE EXCEPTION 'DEFINITION_CHANGED_REFRESH_REVIEW'; END IF;
 EXECUTE $definition$CREATE OR REPLACE FUNCTION public.appeal_workbench(p_org uuid)
 RETURNS TABLE(denial_id uuid, appeal_id uuid, status text, letter_category text, payer text, carc text, rarc text[], category text, amount numeric, expected numeric, estimate numeric, rate numeric, rate_basis integer, appeal_deadline date, days_left integer, claim_ref text, cpt text, has_letter boolean, letter_ai boolean, sent_at date, pending_at date, closed_at date, recovered_amount numeric, attachments jsonb, updated_at timestamp with time zone, standard_estimate numeric, default_rate numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_over numeric := get_setting('denials.overturn_rate', 0.5);
        v_min numeric := get_setting('appeals.min_closed_for_rate', 20);
begin
  if p_org is null or not (public.is_internal_reviewer() AND public.can_manage_actions(p_org)) then raise exception 'Not allowed'; end if;
  return query
  with g as (select * from appeal_group_rates(p_org) r where r.closed >= v_min),
   allowed_history as materialized (
     select c.payer_id, cl.cpt, cl.allowed, cl.units, cl.charge
     from public.claim_lines cl join public.claims c on c.id = cl.claim_id
     where cl.org_id = p_org and cl.allowed > 0
   ),
   allowed_by_code as materialized (
     select payer_id, cpt, avg(allowed / nullif(units, 0)) as unit_allowed
     from allowed_history group by payer_id, cpt
   ),
   allowed_by_payer as materialized (
     select payer_id, sum(allowed) / nullif(sum(charge), 0) as charge_ratio
     from allowed_history group by payer_id
   ),
  base as (
    select d.id, a.id aid, a.status ast,
      case when d.category = 'eligibility' then null else coalesce(a.letter_category, appeal_letter_category(d.category)) end lc,
      coalesce(py.name, 'Unknown payer') pn,
      d.carc dc, d.rarc dr, coalesce(d.category, 'other') cat, coalesce(d.denied_amount, cl.charge) amt,
      round(coalesce(ac.unit_allowed * cl.units, ar.charge_ratio * cl.charge, 0), 2) ex, g.rate gr, g.closed gc, d.appeal_deadline dl,
      c.claim_number cn, cl.cpt cp, a.letter_text is not null hl, coalesce(a.letter_ai, false) la, a.sent_at, a.pending_at, a.closed_at,
      a.recovered_amount, coalesce(a.attachments, '[]'::jsonb) att, a.updated_at
    from denials d
    join claim_lines cl on cl.id = d.claim_line_id
    join claims c on c.id = cl.claim_id
    left join payers py on py.id = d.payer_id
    left join appeals a on a.denial_id = d.id
     left join allowed_by_code ac on ac.payer_id = d.payer_id and ac.cpt = cl.cpt
     left join allowed_by_payer ar on ar.payer_id = d.payer_id
    left join g on g.payer_id is not distinct from d.payer_id and g.carc is not distinct from d.carc and g.category = coalesce(d.category, 'other')
    where d.org_id = p_org and (a.id is not null or ((appeal_letter_category(d.category) is not null or d.category = 'eligibility')
          and (d.appeal_deadline is null or d.appeal_deadline >= current_date))))
  select b.id, b.aid, coalesce(b.ast, 'not_started'), b.lc, b.pn, b.dc, b.dr, b.cat, b.amt, b.ex,
    case when b.cat = 'timely_filing' or b.dl < current_date then null else round(b.ex * coalesce(b.gr, v_over), 2) end,
    coalesce(b.gr, v_over), coalesce(b.gc, 0), b.dl, (b.dl - current_date)::int,
    case when b.cn is null then null else '••' || right(b.cn, 4) end, b.cp, b.hl and b.cat <> 'eligibility', b.la, b.sent_at, b.pending_at, b.closed_at,
    b.recovered_amount, b.att, b.updated_at,
    case when b.cat = 'timely_filing' or b.dl < current_date then null else round(b.ex * v_over, 2) end, v_over
  from base b order by b.dl nulls last, b.amt desc;
end $function$;$definition$;
 IF md5(pg_get_functiondef('public.appeal_workbench(uuid)'::regprocedure)) IS DISTINCT FROM 'e280b45bb69be54e0ff61794113327e9' THEN RAISE EXCEPTION 'POSTCHECK_FAILED'; END IF;
END $review$;
