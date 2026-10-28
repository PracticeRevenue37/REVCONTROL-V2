-- Appeal learning is shown beside the audit, never inside it: restore engine_denials exactly as before the Appeals build.
create or replace function public.engine_denials(p_run uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  x record; r record;
  v_hi numeric := get_setting('denials.high_rate_pct', 10);
  v_med numeric := get_setting('denials.medium_rate_pct', 5);
  v_min numeric := get_setting('denials.min_lines', 50);
  v_over numeric := get_setting('denials.overturn_rate', 0.5);
  v_red numeric := get_setting('denials.preventable_reduction', 0.5);
  v_payers jsonb := '[]'; v_reasons jsonb; v_trend jsonb;
  v_rl numeric; v_rd numeric; v_recov numeric; v_prev numeric; v_prev_share numeric; v_tf int; v_tf_usd numeric;
begin
  select * into x from _run_ctx(p_run);
  for r in
    select coalesce(py.name, 'Unknown payer') as payer, count(*) as lines, count(*) filter (where l.denied) as dl,
           sum(l.charge) as billed, coalesce(sum(l.charge) filter (where l.denied), 0) as dusd
    from v_audit_lines l left join payers py on py.id = l.payer_id
    where l.org_id = x.org and l.dos between x.d_start and x.d_end
    group by 1 order by 1
  loop
    v_rl := round(100.0 * r.dl / r.lines, 2);
    v_rd := round(100.0 * r.dusd / nullif(r.billed, 0), 2);
    v_payers := v_payers || jsonb_build_object('payer', r.payer, 'lines', r.lines, 'denied_lines', r.dl,
      'denial_rate_lines_pct', v_rl, 'billed_usd', r.billed, 'denied_usd', r.dusd, 'denial_rate_dollars_pct', v_rd);
    if r.lines >= v_min and v_rl > v_med then
      insert into findings (run_id, org_id, engine, category, title, detail, direction, severity, dollar_impact, evidence)
      values (p_run, x.org, 'denials', 'denial_rate',
        format('%s denial rate is %s%%', r.payer, v_rl),
        format('%s of %s lines were denied (%s%% of billed dollars). Target: under %s%%.', r.dl, r.lines, v_rd, v_med),
        'lost_revenue', (case when v_rl > v_hi then 'high' else 'medium' end)::severity, 0,
        jsonb_build_object('rule', '8.1 denial rate by payer', 'payer', r.payer, 'lines', r.lines,
                           'denied_lines', r.dl, 'thresholds', jsonb_build_object('high', v_hi, 'medium', v_med)));
    end if;
  end loop;
  create temp table if not exists _den (line_id uuid, category text, charge numeric, expected numeric,
                                        appeal_deadline date, dos date) on commit drop;
  truncate _den;
  insert into _den
  select l.line_id, coalesce(l.denial_category, 'other'), l.charge,
         line_expected_allowed(x.org, l.payer_id, l.cpt, l.units, l.charge), l.appeal_deadline, l.dos
  from v_audit_lines l where l.org_id = x.org and l.denied and l.dos between x.d_start and x.d_end;
  select coalesce(jsonb_agg(t order by t.billed_usd desc), '[]') into v_reasons from (
    select category, count(*) as lines, sum(charge) as billed_usd, round(sum(expected), 2) as expected_usd
    from _den group by category order by sum(charge) desc limit 10) t;
  select coalesce(jsonb_agg(t order by t.month), '[]') into v_trend from (
    select to_char(date_trunc('month', dos), 'YYYY-MM') as month, count(*) as denied_lines, sum(charge) as denied_usd
    from _den group by 1) t;
  select round(100.0 * count(*) filter (where category in ('eligibility','prior_auth','coding_bundling','missing_info',
            'duplicate','timely_filing','credentialing','medical_necessity')) / nullif(count(*), 0), 1)
    into v_prev_share from _den;
  select coalesce(sum(expected), 0) * v_over into v_recov from _den
   where category <> 'timely_filing' and (appeal_deadline is null or appeal_deadline >= current_date);
  select coalesce(sum(expected), 0) * x.ann * v_red into v_prev from _den
   where category in ('eligibility','prior_auth','missing_info','duplicate','credentialing','medical_necessity');
  select count(*), coalesce(sum(expected), 0) into v_tf, v_tf_usd from _den where category = 'timely_filing';
  if v_recov > 0 then
    insert into findings (run_id, org_id, engine, category, title, detail, direction, severity, dollar_impact, evidence)
    values (p_run, x.org, 'denials', 'recoverable', 'Denied claims you can still appeal',
      format('Denials still inside the appeal window. Estimate = expected payment x %s%% historical overturn rate.', round(v_over * 100)),
      'lost_revenue', 'high', round(v_recov, 2),
      jsonb_build_object('rule', '8.1 recoverable = appealable denied $ x overturn rate', 'overturn_rate', v_over,
        'line_ids', (select jsonb_agg(line_id) from (select line_id from _den where category <> 'timely_filing'
                     and (appeal_deadline is null or appeal_deadline >= current_date) limit 500) s)));
  end if;
  for r in select category, count(*) n, sum(expected) usd from _den
           where category in ('eligibility','prior_auth','missing_info','duplicate','credentialing','medical_necessity')
           group by 1 order by 3 desc loop
    insert into findings (run_id, org_id, engine, category, title, detail, direction, severity, dollar_impact, evidence)
    values (p_run, x.org, 'denials', r.category,
      format('Preventable %s denials', replace(r.category, '_', ' ')),
      format('%s lines denied for %s. Fixing the front-end or billing step can prevent these.', r.n, replace(r.category, '_', ' ')),
      'lost_revenue', 'medium', round(r.usd * x.ann * v_red, 2),
      jsonb_build_object('rule', '8.1 preventable category (annualized x reduction assumption)', 'lines', r.n,
                         'reduction_assumption', v_red));
  end loop;
  if v_tf > 0 then
    insert into findings (run_id, org_id, engine, category, title, detail, direction, severity, dollar_impact, evidence)
    values (p_run, x.org, 'denials', 'timely_filing', format('%s timely filing denials', v_tf),
      'Claims denied because they were filed too late. These cannot be recovered.',
      'lost_revenue', 'high', round(v_tf_usd * x.ann, 2),
      jsonb_build_object('rule', '8.1 any timely filing denial = high', 'lines', v_tf));
  end if;
  return jsonb_build_object('by_payer', v_payers, 'top_reasons', v_reasons, 'trend', v_trend,
    'preventable_share_pct', v_prev_share, 'recoverable_usd', round(v_recov, 2),
    'preventable_future_usd', round(v_prev, 2), 'timely_filing_lines', v_tf);
end $$;

drop function if exists public.appeal_workbench(uuid);
create or replace function public.appeal_workbench(p_org uuid)
returns table (denial_id uuid, appeal_id uuid, status text, letter_category text, payer text, carc text, rarc text[],
  category text, amount numeric, expected numeric, estimate numeric, rate numeric, rate_basis int, appeal_deadline date,
  days_left int, claim_ref text, cpt text, has_letter boolean, letter_ai boolean, sent_at date, pending_at date, closed_at date,
  recovered_amount numeric, attachments jsonb, updated_at timestamptz,
  standard_estimate numeric, default_rate numeric)
language plpgsql stable security definer set search_path = public as $$
declare v_over numeric := get_setting('denials.overturn_rate', 0.5);
        v_min numeric := get_setting('appeals.min_closed_for_rate', 20);
begin
  if p_org is null or not public.can_manage_actions(p_org) then raise exception 'Not allowed'; end if;
  return query
  with g as (select * from appeal_group_rates(p_org) r where r.closed >= v_min),
  base as (
    select d.id, a.id aid, a.status ast, coalesce(a.letter_category, appeal_letter_category(d.category)) lc, coalesce(py.name, 'Unknown payer') pn,
      d.carc dc, d.rarc dr, coalesce(d.category, 'other') cat, coalesce(d.denied_amount, cl.charge) amt,
      line_expected_allowed(p_org, d.payer_id, cl.cpt, cl.units, cl.charge) ex, g.rate gr, g.closed gc, d.appeal_deadline dl,
      c.claim_number cn, cl.cpt cp, a.letter_text is not null hl, coalesce(a.letter_ai, false) la, a.sent_at, a.pending_at, a.closed_at,
      a.recovered_amount, coalesce(a.attachments, '[]'::jsonb) att, a.updated_at
    from denials d
    join claim_lines cl on cl.id = d.claim_line_id
    join claims c on c.id = cl.claim_id
    left join payers py on py.id = d.payer_id
    left join appeals a on a.denial_id = d.id
    left join g on g.payer_id is not distinct from d.payer_id and g.carc is not distinct from d.carc and g.category = coalesce(d.category, 'other')
    where d.org_id = p_org and (a.id is not null or (appeal_letter_category(d.category) is not null
          and (d.appeal_deadline is null or d.appeal_deadline >= current_date))))
  select b.id, b.aid, coalesce(b.ast, 'not_started'), b.lc, b.pn, b.dc, b.dr, b.cat, b.amt, b.ex,
    case when b.cat = 'timely_filing' then null else round(b.ex * coalesce(b.gr, v_over), 2) end,
    coalesce(b.gr, v_over), coalesce(b.gc, 0), b.dl, (b.dl - current_date)::int,
    case when b.cn is null then null else '••' || right(b.cn, 4) end, b.cp, b.hl, b.la, b.sent_at, b.pending_at, b.closed_at,
    b.recovered_amount, b.att, b.updated_at,
    case when b.cat = 'timely_filing' then null else round(b.ex * v_over, 2) end, v_over
  from base b order by b.dl nulls last, b.amt desc;
end $$;
revoke all on function public.appeal_workbench(uuid) from public, anon;
grant execute on function public.appeal_workbench(uuid) to authenticated, service_role;
