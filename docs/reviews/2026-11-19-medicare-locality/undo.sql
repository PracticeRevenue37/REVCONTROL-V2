-- REVIEW ONLY. Turn the product switch OFF via the reviewed admin action first.
-- Restore the captured 19 Nov definition; before running, verify current engine equals fix.sql,
-- no workers are in flight and no later engine change would be overwritten.
CREATE OR REPLACE FUNCTION public.engine_underpayment(p_run uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  x record; r record; v_total numeric := 0; v_lines int := 0; v_no_contract jsonb; v_by_payer jsonb; v_by_cpt jsonb;
  v_minusd numeric := get_setting('underpay.min_usd', 2); v_minpct numeric := get_setting('underpay.min_pct', 3);
begin
  select * into x from _run_ctx(p_run);
  create temp table if not exists _up (line_id uuid, claim_id uuid, payer_id uuid, payer text, cpt text, modifiers text[],
                                       mpi text, rate numeric, units numeric, expected numeric, allowed numeric) on commit drop;
  truncate _up;
  insert into _up
  select l.line_id, l.claim_id, l.payer_id, py.name, l.cpt, l.modifiers,
    (select m.mult_proc_indicator from ref_mpfs m where m.cpt = l.cpt and m.modifier is null order by m.year desc limit 1),
    coalesce(
      (select fs.rate from fee_schedules fs where fs.org_id = x.org and fs.payer_id = l.payer_id and fs.cpt = l.cpt
         and (fs.modifier is null or fs.modifier = any(l.modifiers)) order by fs.modifier nulls last limit 1),
      case when py.payer_type = 'medicare' then
        (select case when l.pos in ('19','21','22','23','24','26','31','34','51','52','53','56','61') then m.facility_rate
                     else m.nonfacility_rate end
           from ref_mpfs m where m.cpt = l.cpt and m.modifier is null order by m.year desc limit 1) end),
    l.units, null, l.allowed
  from v_audit_lines l join payers py on py.id = l.payer_id
  where l.org_id = x.org and l.dos between x.d_start and x.d_end and not l.denied and l.allowed > 0;
  update _up u set expected = u.rate * u.units * case when '51' = any(u.modifiers) or s.rn > 1 then 0.5 else 1 end
  from (select line_id, case when mpi = '2' then row_number() over (partition by claim_id, (mpi = '2')
                                                   order by rate * units desc nulls last) else 1 end rn from _up) s
  where s.line_id = u.line_id;
  perform public.contract_apply_underpayment(p_run);
  for r in
    select payer, cpt, count(*) n, sum(expected - allowed) var,
           jsonb_agg(jsonb_build_object('id', line_id, 'e', round(expected, 2))) lines
    from _up where expected is not null and expected - allowed > v_minusd and (expected - allowed) > expected * v_minpct / 100
    group by payer, cpt order by sum(expected - allowed) desc
  loop
    v_total := v_total + r.var; v_lines := v_lines + r.n;
    insert into findings (run_id, org_id, engine, category, title, detail, direction, severity, dollar_impact, evidence)
    values (p_run, x.org, 'underpayment', 'underpaid_cpt',
      format('%s underpaid %s on %s lines', r.payer, r.cpt, r.n),
      format('Paid $%s less than the contract/fee schedule in the audit period (annualized in the dollar figure). Add these to an appeal list.', round(r.var, 2)),
      'lost_revenue', 'medium', round(r.var * x.ann, 2),
      jsonb_build_object('rule', format('8.4 variance = expected - allowed; flag when > $%s and > %s%% (MPPR applied)', v_minusd, v_minpct),
                         'payer', r.payer, 'cpt', r.cpt, 'lines', r.n, 'period_variance_usd', round(r.var, 2), 'line_detail', r.lines));
  end loop;
  select coalesce(jsonb_agg(t order by t.usd desc), '[]') into v_by_payer from (
    select evidence->>'payer' payer, sum((evidence->>'lines')::int) lines, sum((evidence->>'period_variance_usd')::numeric) usd
    from findings where run_id = p_run and engine = 'underpayment' group by 1) t;
  select coalesce(jsonb_agg(t order by t.usd desc), '[]') into v_by_cpt from (
    select evidence->>'payer' payer, evidence->>'cpt' cpt, (evidence->>'lines')::int lines, (evidence->>'period_variance_usd')::numeric usd
    from findings where run_id = p_run and engine = 'underpayment' order by 4 desc limit 25) t;
  select coalesce(jsonb_agg(distinct payer), '[]') into v_no_contract from _up u
   join payers py on py.id = u.payer_id where u.rate is null and py.payer_type <> 'medicare';
  return jsonb_build_object('underpaid_lines', v_lines, 'period_variance_usd', round(v_total, 2),
    'annualized_usd', round(v_total * x.ann, 2), 'payers_without_contract', v_no_contract,
    'by_payer', v_by_payer, 'by_cpt', v_by_cpt,
    'note', 'Commercial payers without an uploaded fee schedule are not checked. Upload contracts to include them.');
end $function$;
-- Preserve imported data, approved mappings, audit logs, findings and published reports.
-- Tables remain locked and inert after the engine is restored; no DROP is needed.
