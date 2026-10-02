-- =====================================================================
-- Migration 0008: Tier 1 audit engines + scoring + start_audit()
-- (PRD sections 8.1-8.12, 10.4, 10.5, 15)
--
-- Demo architecture (1-week build): engines are Postgres functions run
-- by start_audit() in one call. PRD target: one Edge Function per engine
-- on a pgmq queue. Engine logic is identical, so moving later is simple.
-- Rules code, not AI. Every finding stores its evidence (rule + rows).
-- Findings contain NO patient identifiers (only internal line ids).
-- Safe to re-run.
-- =====================================================================

-- ---------- base view: one row per claim line ------------------------
create or replace view public.v_audit_lines with (security_invoker = true) as
select cl.id as line_id, cl.org_id, c.id as claim_id, c.claim_number, c.dos, c.pos, c.patient_hash,
       c.provider_id, c.payer_id, py.payer_type, c.claim_created,
       cl.line_no, cl.cpt, cl.modifiers, cl.units, cl.icd10, cl.charge, cl.allowed, cl.paid,
       (d.id is not null) as denied, d.category as denial_category, d.carc as denial_carc,
       d.denied_amount, d.appeal_deadline
from claim_lines cl
join claims c on c.id = cl.claim_id
left join payers py on py.id = c.payer_id
left join denials d on d.claim_line_id = cl.id;
revoke all on public.v_audit_lines from anon, authenticated;

-- expected allowed $ for a line: avg allowed per unit for same payer+CPT, else payer allowed/charge ratio
create or replace function public.line_expected_allowed(p_org uuid, p_payer uuid, p_cpt text, p_units numeric, p_charge numeric)
returns numeric language sql stable security definer set search_path = public as $$
  select round(coalesce(
    (select avg(cl.allowed / nullif(cl.units, 0)) from claim_lines cl join claims c on c.id = cl.claim_id
      where cl.org_id = p_org and c.payer_id = p_payer and cl.cpt = p_cpt and cl.allowed > 0) * p_units,
    (select sum(cl.allowed) / nullif(sum(cl.charge), 0) from claim_lines cl join claims c on c.id = cl.claim_id
      where cl.org_id = p_org and c.payer_id = p_payer and cl.allowed > 0) * p_charge,
    0), 2)
$$;

create or replace function public._run_ctx(p_run uuid, out org uuid, out d_start date, out d_end date, out ann numeric)
language sql stable security definer set search_path = public as $$
  select org_id, period_start, period_end, 365.0 / greatest(period_end - period_start + 1, 1) from audit_runs where id = p_run
$$;

-- =====================================================================
-- 8.1 DENIALS
-- =====================================================================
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

  -- denied lines with estimated value (expected allowed, not charge)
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

  -- preventable categories (coding_bundling is counted in the NCCI bucket, not here, to avoid double counting)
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

-- =====================================================================
-- 8.2 A/R AND COLLECTIONS
-- =====================================================================
create or replace function public.engine_ar(p_run uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  x record; v_asof date; v_total numeric; v_o90 numeric; v_o120 numeric; v_g90 numeric;
  v_days numeric; v_o90p numeric; v_ncr numeric; v_pay numeric; v_billed numeric; v_contract numeric;
  v_good numeric := get_setting('ar.days_good', 35); v_fair numeric := get_setting('ar.days_fair', 50);
  v_t90 numeric := get_setting('ar.over90_target_pct', 15); v_tncr numeric := get_setting('ar.ncr_target_pct', 96);
  v_coll numeric := get_setting('ar.collectability_120', 0.30); v_buckets jsonb;
begin
  select * into x from _run_ctx(p_run);
  select max(as_of) into v_asof from ar_snapshots where org_id = x.org;
  if v_asof is null then return jsonb_build_object('skipped', 'No A/R aging report uploaded'); end if;

  select sum(balance), coalesce(sum(balance) filter (where bucket in ('91-120','120+')), 0),
         coalesce(sum(balance) filter (where bucket = '120+'), 0)
    into v_total, v_o90, v_o120 from ar_snapshots where org_id = x.org and as_of = v_asof;
  select coalesce(sum(charge), 0) into v_g90 from v_audit_lines
   where org_id = x.org and dos > v_asof - 90 and dos <= v_asof;
  v_days := round(v_total / nullif(v_g90 / 90.0, 0), 1);
  v_o90p := round(100 * v_o90 / nullif(v_total, 0), 2);

  select sum(r.paid + coalesce(r.patient_resp, 0)), sum(r.billed),
         coalesce(sum(r.billed - r.allowed) filter (where d.id is null), 0)
    into v_pay, v_billed, v_contract
  from remits r join claim_lines cl on cl.id = r.claim_line_id join claims c on c.id = cl.claim_id
  left join denials d on d.claim_line_id = cl.id
  where r.org_id = x.org and c.dos between x.d_start and x.d_end;
  v_ncr := round(100 * v_pay / nullif(v_billed - v_contract, 0), 2);

  select jsonb_agg(t) into v_buckets from (
    select py.name as payer, a.bucket, a.balance from ar_snapshots a left join payers py on py.id = a.payer_id
    where a.org_id = x.org and a.as_of = v_asof order by py.name, a.bucket) t;

  if v_days > v_fair then
    insert into findings (run_id, org_id, engine, category, title, detail, direction, severity, dollar_impact, evidence)
    values (p_run, x.org, 'ar', 'days_in_ar', format('Days in A/R is %s', v_days),
      format('Target is under %s days. Money is taking too long to come in.', v_good), 'lost_revenue', 'medium', 0,
      jsonb_build_object('rule', '8.2 days in A/R = total A/R / (gross charges last 90 days / 90)', 'total_ar', v_total, 'gross_90d', v_g90));
  elsif v_days > v_good then
    insert into findings (run_id, org_id, engine, category, title, detail, direction, severity, dollar_impact, evidence)
    values (p_run, x.org, 'ar', 'days_in_ar', format('Days in A/R is %s (fair)', v_days),
      format('Good is under %s days; over %s is a problem.', v_good, v_fair), 'info', 'low', 0,
      jsonb_build_object('rule', '8.2 days in A/R', 'total_ar', v_total, 'gross_90d', v_g90));
  end if;
  if v_o90p > v_t90 then
    insert into findings (run_id, org_id, engine, category, title, detail, direction, severity, dollar_impact, evidence)
    values (p_run, x.org, 'ar', 'ar_over_90', format('%s%% of A/R is over 90 days old', v_o90p),
      format('Target is under %s%%. Old balances get harder to collect.', v_t90), 'lost_revenue', 'medium', 0,
      jsonb_build_object('rule', '8.2 A/R over 90 = (91-120 + 120+) / total', 'over_90', v_o90, 'total', v_total));
  end if;
  if v_ncr < v_tncr then
    insert into findings (run_id, org_id, engine, category, title, detail, direction, severity, dollar_impact, evidence)
    values (p_run, x.org, 'ar', 'net_collection_rate', format('Net collection rate is %s%%', v_ncr),
      format('Target is %s%% or higher. You collect less than you are allowed to.', v_tncr), 'lost_revenue', 'medium', 0,
      jsonb_build_object('rule', '8.2 NCR = payments / (charges - contractual adjustments)', 'payments', v_pay,
                         'charges', v_billed, 'contractual', v_contract));
  end if;
  if v_o120 > 0 then
    insert into findings (run_id, org_id, engine, category, title, detail, direction, severity, dollar_impact, evidence)
    values (p_run, x.org, 'ar', 'aged_ar', 'Old A/R at risk (over 120 days)',
      format('Estimate: $%s over 120 days x %s%% assumed collectable.', v_o120, round(v_coll * 100)),
      'lost_revenue', 'medium', round(v_o120 * v_coll, 2),
      jsonb_build_object('rule', '8.2 A/R over 120 x collectability (estimate)', 'over_120', v_o120, 'collectability', v_coll));
  end if;

  return jsonb_build_object('as_of', v_asof, 'total_ar', v_total, 'gross_charges_90d', v_g90, 'days_in_ar', v_days,
    'ar_over_90_pct', v_o90p, 'net_collection_rate_pct', v_ncr, 'ar_over_120', v_o120,
    'aged_ar_at_risk_usd', round(v_o120 * v_coll, 2), 'buckets', coalesce(v_buckets, '[]'),
    'benchmarks', jsonb_build_object('days_good', v_good, 'days_fair', v_fair, 'over90_pct', v_t90, 'ncr_pct', v_tncr));
end $$;

-- =====================================================================
-- 8.4 UNDERPAYMENTS
-- =====================================================================
create or replace function public.engine_underpayment(p_run uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  x record; r record; v_total numeric := 0; v_lines int := 0; v_no_contract jsonb;
  v_minusd numeric := get_setting('underpay.min_usd', 2); v_minpct numeric := get_setting('underpay.min_pct', 3);
begin
  select * into x from _run_ctx(p_run);
  create temp table if not exists _up (line_id uuid, payer_id uuid, payer text, cpt text, expected numeric, allowed numeric) on commit drop;
  truncate _up;
  insert into _up
  select l.line_id, l.payer_id, py.name, l.cpt,
    coalesce(
      (select fs.rate from fee_schedules fs where fs.org_id = x.org and fs.payer_id = l.payer_id and fs.cpt = l.cpt
         and (fs.modifier is null or fs.modifier = any(l.modifiers)) order by fs.modifier nulls last limit 1),
      case when py.payer_type = 'medicare' then
        (select case when l.pos in ('21','22','23','24') then m.facility_rate else m.nonfacility_rate end
           from ref_mpfs m where m.cpt = l.cpt and m.modifier is null order by m.year desc limit 1) end
    ) * l.units,
    l.allowed
  from v_audit_lines l join payers py on py.id = l.payer_id
  where l.org_id = x.org and l.dos between x.d_start and x.d_end and not l.denied and l.allowed > 0;

  for r in
    select payer, cpt, count(*) n, sum(expected - allowed) var, jsonb_agg(line_id) ids
    from _up where expected is not null and expected - allowed > v_minusd and (expected - allowed) > expected * v_minpct / 100
    group by payer, cpt order by sum(expected - allowed) desc
  loop
    v_total := v_total + r.var; v_lines := v_lines + r.n;
    insert into findings (run_id, org_id, engine, category, title, detail, direction, severity, dollar_impact, evidence)
    values (p_run, x.org, 'underpayment', 'underpaid_cpt',
      format('%s underpaid %s on %s lines', r.payer, r.cpt, r.n),
      format('Paid $%s less than the contract/fee schedule in the audit period (annualized in the dollar figure). Add these to an appeal list.', round(r.var, 2)),
      'lost_revenue', 'medium', round(r.var * x.ann, 2),
      jsonb_build_object('rule', format('8.4 variance = expected - allowed; flag when > $%s and > %s%%', v_minusd, v_minpct),
                         'period_variance_usd', round(r.var, 2), 'line_ids', r.ids));
  end loop;

  select coalesce(jsonb_agg(distinct payer), '[]') into v_no_contract from _up u
   join payers py on py.id = u.payer_id where u.expected is null and py.payer_type <> 'medicare';

  return jsonb_build_object('underpaid_lines', v_lines, 'period_variance_usd', round(v_total, 2),
    'annualized_usd', round(v_total * x.ann, 2), 'payers_without_contract', v_no_contract,
    'note', 'Multiple procedure reduction not applied yet (PRD 8.4 rule needs coding-lead definition). Commercial payers without an uploaded fee schedule are not checked.');
end $$;

-- =====================================================================
-- 8.5 E/M DISTRIBUTION (screening only)
-- =====================================================================
create or replace function public.engine_em_distribution(p_run uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  x record; r record; v_out jsonb := '[]'; v_bench numeric; v_share numeric; v_diff numeric; v_need int; v_fee numeric;
  v_pts numeric := get_setting('em.diff_points', 15); v_min numeric := get_setting('em.min_lines', 50);
begin
  select * into x from _run_ctx(p_run);
  select coalesce((select nonfacility_rate from ref_mpfs where cpt = '99214' order by year desc limit 1), 0)
       - coalesce((select nonfacility_rate from ref_mpfs where cpt = '99213' order by year desc limit 1), 0) into v_fee;

  for r in
    select pr.id, pr.full_name,
           coalesce(lower(pr.specialty), lower(o.specialty), 'dermatology') as spec,
           count(*) as n,
           count(*) filter (where l.cpt = '99212') c12, count(*) filter (where l.cpt = '99213') c13,
           count(*) filter (where l.cpt = '99214') c14, count(*) filter (where l.cpt = '99215') c15
    from v_audit_lines l join providers pr on pr.id = l.provider_id join organizations o on o.id = l.org_id
    where l.org_id = x.org and l.dos between x.d_start and x.d_end and l.cpt in ('99212','99213','99214','99215')
    group by pr.id, pr.full_name, 3
  loop
    select sum(share_pct) into v_bench from ref_em_benchmarks
     where specialty = r.spec and cpt in ('99214','99215')
       and year = (select max(year) from ref_em_benchmarks where specialty = r.spec);
    v_share := round(100.0 * (r.c14 + r.c15) / r.n, 2);
    v_out := v_out || jsonb_build_object('provider', r.full_name, 'lines', r.n,
      'share_pct', jsonb_build_object('99212', round(100.0*r.c12/r.n,2), '99213', round(100.0*r.c13/r.n,2),
                                      '99214', round(100.0*r.c14/r.n,2), '99215', round(100.0*r.c15/r.n,2)),
      'share_99214_99215_pct', v_share, 'benchmark_99214_99215_pct', v_bench,
      'status', case when r.n < v_min then 'insufficient_data' when v_bench is null then 'no_benchmark' else 'assessed' end);
    continue when r.n < v_min or v_bench is null;
    v_diff := v_share - v_bench;
    if v_diff > v_pts then
      insert into findings (run_id, org_id, engine, category, title, detail, provider_id, direction, severity, dollar_impact, evidence)
      values (p_run, x.org, 'em_distribution', 'em_high',
        format('%s bills high E/M levels more than peers (screening)', r.full_name),
        format('%s%% of visits are 99214/99215 vs a %s%% benchmark. This is a screening flag, not a coding error; a chart review is needed.', v_share, v_bench),
        r.id, 'overcode', 'medium', 0,
        jsonb_build_object('rule', format('8.5 top-2 share > benchmark + %s points', v_pts), 'lines', r.n, 'share', v_share, 'benchmark', v_bench));
    elsif v_diff < -v_pts then
      v_need := ceil((v_bench - v_share) / 100.0 * r.n);
      insert into findings (run_id, org_id, engine, category, title, detail, provider_id, direction, severity, dollar_impact, evidence)
      values (p_run, x.org, 'em_distribution', 'em_low',
        format('%s may be undercoding E/M visits (screening)', r.full_name),
        format('%s%% of visits are 99214/99215 vs a %s%% benchmark. About %s visits would need to move up one level to reach it. Screening estimate, not a coding error.', v_share, v_bench, v_need),
        r.id, 'undercode', 'medium', round(v_need * v_fee * x.ann, 2),
        jsonb_build_object('rule', '8.5 visits to move up one level x fee difference (annualized)', 'visits_to_move', v_need,
                           'fee_difference', v_fee, 'share', v_share, 'benchmark', v_bench));
    end if;
  end loop;
  return jsonb_build_object('providers', v_out, 'note', 'Screening flags only. Benchmarks marked SAMPLE-TEST are placeholders.');
end $$;

-- =====================================================================
-- 8.6 MODIFIERS
-- =====================================================================
create or replace function public.engine_modifiers(p_run uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  x record; r record; v_out jsonb := '[]'; v_practice numeric; v_high numeric := get_setting('modifiers.mod25_high_pct', 80);
  v_glob int;
begin
  select * into x from _run_ctx(p_run);
  create temp table if not exists _em_proc (line_id uuid, provider_id uuid, has25 boolean) on commit drop;
  truncate _em_proc;
  insert into _em_proc
  select e.line_id, e.provider_id, '25' = any(e.modifiers)
  from v_audit_lines e
  where e.org_id = x.org and e.dos between x.d_start and x.d_end and e.cpt like '992%'
    and exists (select 1 from v_audit_lines p join ref_mpfs m on m.cpt = p.cpt and m.global_days in ('000','010')
                where p.claim_id = e.claim_id and p.line_id <> e.line_id);
  select round(100.0 * count(*) filter (where has25) / nullif(count(*), 0), 2) into v_practice from _em_proc;

  for r in select pr.id, pr.full_name, count(*) n, count(*) filter (where has25) n25
           from _em_proc e join providers pr on pr.id = e.provider_id group by pr.id, pr.full_name loop
    v_out := v_out || jsonb_build_object('provider', r.full_name, 'em_with_minor_procedure', r.n, 'with_25', r.n25,
                                         'mod25_rate_pct', round(100.0 * r.n25 / r.n, 2));
    if 100.0 * r.n25 / r.n > v_high then
      insert into findings (run_id, org_id, engine, category, title, detail, provider_id, direction, severity, dollar_impact, evidence)
      values (p_run, x.org, 'modifiers', 'mod25_rate',
        format('%s uses modifier 25 on %s%% of visits with a minor procedure', r.full_name, round(100.0 * r.n25 / r.n, 1)),
        format('Practice average is %s%%; review threshold is %s%%. Each use needs a separately documented visit.', v_practice, v_high),
        r.id, 'compliance', 'medium', 0,
        jsonb_build_object('rule', '8.6 E/M lines with 25 / E/M lines on same claim as a 0- or 10-day global procedure',
                           'lines', r.n, 'with_25', r.n25));
    end if;
  end loop;

  -- global period: E/M within the global window after a procedure, no 24/25/57/58/78/79
  select count(*) into v_glob
  from v_audit_lines e
  join v_audit_lines p on p.org_id = e.org_id and p.patient_hash = e.patient_hash and p.provider_id = e.provider_id
  join ref_mpfs m on m.cpt = p.cpt and m.global_days in ('010','090')
  where e.org_id = x.org and e.cpt like '992%' and e.dos between x.d_start and x.d_end
    and e.dos > p.dos and e.dos <= p.dos + (m.global_days::int)
    and not (e.modifiers && array['24','25','57','58','78','79']);
  if v_glob > 0 then
    insert into findings (run_id, org_id, engine, category, title, detail, direction, severity, dollar_impact, evidence)
    values (p_run, x.org, 'modifiers', 'global_period',
      format('%s visits billed inside a surgical global period', v_glob),
      'Follow-up care in the global period is included in the procedure payment unless an exception modifier applies (24, 25, 57, 58, 78, 79).',
      'compliance', 'medium', 0, jsonb_build_object('rule', '8.6 global period check', 'lines', v_glob));
  end if;

  return jsonb_build_object('mod25_by_provider', v_out, 'mod25_practice_pct', v_practice,
    'mod25_review_threshold_pct', v_high, 'global_period_lines', v_glob,
    'note', 'Laterality modifier check needs the full CPT list (not loaded yet).');
end $$;

-- =====================================================================
-- 8.3 NCCI (PTP + MUE)
-- =====================================================================
create or replace function public.engine_ncci(p_run uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  x record; r record; v_bund numeric := 0; v_pairs int := 0; v_mue int := 0;
  v_bypass text[] := array['25','59','XE','XP','XS','XU','LT','RT','E1','E2','E3','E4','FA','F1','F2','F3','F4','F5',
                           'F6','F7','F8','F9','TA','T1','T2','T3','T4','T5','T6','T7','T8','T9'];
begin
  select * into x from _run_ctx(p_run);
  if not exists (select 1 from ref_ncci_ptp) then return jsonb_build_object('skipped', 'NCCI reference data not loaded'); end if;

  create temp table if not exists _ptp (col1_line uuid, col2_line uuid, provider_id uuid, col1 text, col2 text,
     indicator smallint, bypassed boolean, payer_type text, col2_denied boolean, col2_value numeric, ref_version text) on commit drop;
  truncate _ptp;
  insert into _ptp
  select a.line_id, b.line_id, a.provider_id, a.cpt, b.cpt, e.modifier_indicator,
         (a.modifiers && v_bypass or b.modifiers && v_bypass), a.payer_type, b.denied,
         case when b.denied then line_expected_allowed(x.org, b.payer_id, b.cpt, b.units, b.charge) else 0 end, e.version
  from v_audit_lines a
  join v_audit_lines b on b.org_id = a.org_id and b.patient_hash = a.patient_hash and b.provider_id = a.provider_id
                      and b.dos = a.dos and b.line_id <> a.line_id
  join ref_ncci_ptp e on e.col1 = a.cpt and e.col2 = b.cpt and e.effective <= a.dos
                     and (e.deletion is null or e.deletion > a.dos)
  where a.org_id = x.org and a.dos between x.d_start and x.d_end;

  for r in select provider_id, col1, col2, count(*) n from _ptp where indicator = 0 group by 1,2,3 loop
    insert into findings (run_id, org_id, engine, category, title, detail, provider_id, direction, severity, dollar_impact, evidence)
    values (p_run, x.org, 'ncci', 'ptp_indicator_0', format('%s billed with %s (never allowed together) on %s encounters', r.col2, r.col1, r.n),
      'NCCI edit with modifier indicator 0: these codes should not be billed together.', r.provider_id, 'compliance', 'high', 0,
      jsonb_build_object('rule', '8.3 PTP modifier indicator 0', 'pairs', r.n));
  end loop;

  for r in select p.provider_id, pr.full_name, count(*) n, count(*) filter (where col2_denied) nd, sum(col2_value) usd,
                  bool_or(payer_type not in ('medicare','medicaid','medicare_advantage','medicaid_mco')) commercial,
                  jsonb_agg(col2_line) ids, max(ref_version) ver
           from _ptp p left join providers pr on pr.id = p.provider_id
           where indicator = 1 and not bypassed group by 1,2 loop
    v_pairs := v_pairs + r.n; v_bund := v_bund + coalesce(r.usd, 0);
    insert into findings (run_id, org_id, engine, category, title, detail, provider_id, direction, severity, dollar_impact, evidence)
    values (p_run, x.org, 'ncci', 'ptp_missing_modifier',
      format('%s: %s code pairs billed without the needed modifier', coalesce(r.full_name, 'Unknown provider'), r.n),
      format('E/M or procedure bundled by an NCCI edit and billed without modifier 25/59/X. %s of these lines were denied.%s',
             r.nd, case when r.commercial then ' Commercial claims checked as an industry-standard rule.' else '' end),
      r.provider_id, 'lost_revenue', 'medium', round(coalesce(r.usd, 0) * x.ann, 2),
      jsonb_build_object('rule', '8.3 PTP indicator 1 without NCCI-associated modifier', 'pairs', r.n, 'denied', r.nd,
                         'reference_version', r.ver, 'line_ids', r.ids));
  end loop;

  -- MUE: units per patient per DOS per CPT
  for r in
    select t.cpt, u.mue_value, count(*) n from (
      select patient_hash, dos, cpt, sum(units) su from v_audit_lines
      where org_id = x.org and dos between x.d_start and x.d_end group by 1,2,3) t
    join ref_ncci_mue u on u.cpt = t.cpt where t.su > u.mue_value group by 1,2
  loop
    v_mue := v_mue + r.n;
    insert into findings (run_id, org_id, engine, category, title, detail, direction, severity, dollar_impact, evidence)
    values (p_run, x.org, 'ncci', 'mue', format('%s billed over its unit limit on %s encounters', r.cpt, r.n),
      format('Medically Unlikely Edit allows %s unit(s) per patient per day.', r.mue_value), 'compliance', 'medium', 0,
      jsonb_build_object('rule', '8.3 units per patient per DOS > MUE', 'mue', r.mue_value, 'encounters', r.n));
  end loop;

  return jsonb_build_object('ptp_pairs_without_modifier', v_pairs, 'bundling_avoidable_usd', round(v_bund * x.ann, 2),
    'mue_encounters', v_mue, 'note', 'Reference edits marked SAMPLE-TEST are a small sample, not the full CMS files.');
end $$;

-- =====================================================================
-- 8.10 ICD-10 SCREEN
-- =====================================================================
create or replace function public.engine_icd10(p_run uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  x record; r record; v_missing int; v_out jsonb := '[]'; v_pct numeric; v_lim numeric := get_setting('hygiene.unspecified_pct', 20);
  v_ref int;
begin
  select * into x from _run_ctx(p_run);
  select count(*) into v_missing from v_audit_lines
   where org_id = x.org and dos between x.d_start and x.d_end and cardinality(icd10) = 0;
  if v_missing > 0 then
    insert into findings (run_id, org_id, engine, category, title, detail, direction, severity, dollar_impact, evidence)
    values (p_run, x.org, 'icd10', 'missing_dx', format('%s lines billed with no diagnosis', v_missing),
      'Every service line needs a linked diagnosis code.', 'compliance', 'high', 0,
      jsonb_build_object('rule', '8.10 claim line with no diagnosis pointer', 'lines', v_missing));
  end if;

  for r in
    select pr.id, pr.full_name, count(*) n,
           count(*) filter (where exists (select 1 from ref_icd10 i where i.code = any(l.icd10) and i.is_unspecified)) nu
    from v_audit_lines l join providers pr on pr.id = l.provider_id
    where l.org_id = x.org and l.dos between x.d_start and x.d_end and cardinality(l.icd10) > 0
    group by pr.id, pr.full_name
  loop
    v_pct := round(100.0 * r.nu / r.n, 2);
    v_out := v_out || jsonb_build_object('provider', r.full_name, 'lines', r.n, 'unspecified_pct', v_pct);
    if v_pct > v_lim then
      insert into findings (run_id, org_id, engine, category, title, detail, provider_id, direction, severity, dollar_impact, evidence)
      values (p_run, x.org, 'icd10', 'unspecified_dx', format('%s uses unspecified diagnosis codes on %s%% of lines', r.full_name, v_pct),
        format('Over %s%% is a flag. Unspecified codes can trigger medical-necessity denials.', v_lim), r.id, 'compliance', 'medium', 0,
        jsonb_build_object('rule', '8.10 share of lines with is_unspecified dx', 'lines', r.n, 'unspecified', r.nu));
    end if;
  end loop;

  select count(*) into v_ref from ref_icd10;
  return jsonb_build_object('missing_dx_lines', v_missing, 'unspecified_by_provider', v_out,
    'validity_check', case when v_ref < 10000 then 'skipped: full ICD-10 file not loaded' else 'done' end,
    'lcd_check', 'skipped: LCD reference not loaded');
end $$;

-- =====================================================================
-- 8.11 BILLING HYGIENE
-- =====================================================================
create or replace function public.engine_hygiene(p_run uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  x record; r record; v_dup int; v_nonpi int; v_lag jsonb := '[]'; v_lim numeric := get_setting('hygiene.charge_lag_days', 5);
begin
  select * into x from _run_ctx(p_run);
  select coalesce(sum(k - 1), 0) into v_dup from (
    select count(distinct claim_id) k from v_audit_lines
    where org_id = x.org and dos between x.d_start and x.d_end and not (modifiers && array['76','77'])
    group by patient_hash, provider_id, cpt, dos, array_to_string(array(select unnest(modifiers) order by 1), ',')
    having count(distinct claim_id) > 1) t;
  if v_dup > 0 then
    insert into findings (run_id, org_id, engine, category, title, detail, direction, severity, dollar_impact, evidence)
    values (p_run, x.org, 'hygiene', 'duplicate_lines', format('%s duplicate lines billed', v_dup),
      'Same patient, provider, code, date and modifiers on two claims, without modifier 76 or 77.', 'compliance', 'high', 0,
      jsonb_build_object('rule', '8.11 duplicate lines', 'lines', v_dup));
  end if;

  select count(*) into v_nonpi from claims where org_id = x.org and dos between x.d_start and x.d_end and provider_id is null;
  if v_nonpi > 0 then
    insert into findings (run_id, org_id, engine, category, title, detail, direction, severity, dollar_impact, evidence)
    values (p_run, x.org, 'hygiene', 'rendering_npi', format('%s claims without a valid rendering provider', v_nonpi),
      'Claims must carry a valid rendering NPI.', 'compliance', 'high', 0, jsonb_build_object('rule', '8.11 rendering NPI missing', 'claims', v_nonpi));
  end if;

  for r in
    select pr.id, pr.full_name, percentile_cont(0.5) within group (order by (c.claim_created - c.dos)) med
    from claims c join providers pr on pr.id = c.provider_id
    where c.org_id = x.org and c.dos between x.d_start and x.d_end and c.claim_created is not null
    group by pr.id, pr.full_name
  loop
    v_lag := v_lag || jsonb_build_object('provider', r.full_name, 'median_days', r.med);
    if r.med > v_lim then
      insert into findings (run_id, org_id, engine, category, title, detail, provider_id, direction, severity, dollar_impact, evidence)
      values (p_run, x.org, 'hygiene', 'charge_lag', format('%s: charges entered %s days after the visit (median)', r.full_name, r.med),
        format('Target is %s days or less. Slow charge entry delays payment and risks timely-filing denials.', v_lim),
        r.id, 'info', 'low', 0, jsonb_build_object('rule', '8.11 median DOS -> claim creation', 'median_days', r.med));
    end if;
  end loop;

  return jsonb_build_object('duplicate_lines', v_dup, 'claims_missing_provider', v_nonpi, 'charge_lag', v_lag,
    'skipped_checks', jsonb_build_array('timely filing risk (payer filing limits not set)', 'credit balances (no balance detail)', 'POS mismatch (location facility type not set)'));
end $$;

-- =====================================================================
-- 8.12 DERMATOLOGY RULES PACK
-- =====================================================================
create or replace function public.engine_specialty(p_run uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  x record; v_spec text; v_bx int; v_17004 int; v_17003 int; v_17110 int;
begin
  select * into x from _run_ctx(p_run);
  select coalesce(lower(specialty), 'dermatology') into v_spec from organizations where id = x.org;
  if v_spec not like 'derm%' then return jsonb_build_object('skipped', 'No rules pack for this specialty yet'); end if;

  select count(*) into v_bx from (
    select claim_id from v_audit_lines where org_id = x.org and dos between x.d_start and x.d_end
      and cpt in ('11102','11104','11106') group by claim_id having count(*) > 1) t;
  select count(*) into v_17004 from (
    select patient_hash, dos from v_audit_lines where org_id = x.org and dos between x.d_start and x.d_end
    group by patient_hash, dos
    having bool_or(cpt = '17004') and bool_or(cpt in ('17000','17003'))) t;
  select count(*) into v_17003 from v_audit_lines
   where org_id = x.org and dos between x.d_start and x.d_end and cpt = '17003' and units > 13;
  select count(*) into v_17110 from (
    select patient_hash, dos from v_audit_lines where org_id = x.org and dos between x.d_start and x.d_end
    group by patient_hash, dos having bool_or(cpt = '17110') and bool_or(cpt = '17111')) t;

  if v_bx > 0 then
    insert into findings (run_id, org_id, engine, category, title, detail, direction, severity, dollar_impact, evidence)
    values (p_run, x.org, 'specialty', 'biopsy_primary_codes', format('%s encounters with more than one primary biopsy code', v_bx),
      'Only one primary biopsy code (11102/11104/11106) per encounter; extra biopsies use the add-on codes (11103/11105/11107).',
      'compliance', 'medium', 0, jsonb_build_object('rule', '8.12 biopsy primary codes', 'encounters', v_bx));
  end if;
  if v_17004 > 0 then
    insert into findings (run_id, org_id, engine, category, title, detail, direction, severity, dollar_impact, evidence)
    values (p_run, x.org, 'specialty', 'premalignant_destruction', format('%s encounters with 17004 billed together with 17000/17003', v_17004),
      '17004 (15+ lesions) is billed alone, not with 17000 or 17003.', 'compliance', 'medium', 0,
      jsonb_build_object('rule', '8.12 premalignant destruction', 'encounters', v_17004));
  end if;
  if v_17003 > 0 then
    insert into findings (run_id, org_id, engine, category, title, detail, direction, severity, dollar_impact, evidence)
    values (p_run, x.org, 'specialty', 'units_17003', format('%s lines of 17003 over 13 units', v_17003),
      '17003 covers lesions 2-14 (max 13 units).', 'compliance', 'medium', 0, jsonb_build_object('rule', '8.12 17003 units', 'lines', v_17003));
  end if;
  if v_17110 > 0 then
    insert into findings (run_id, org_id, engine, category, title, detail, direction, severity, dollar_impact, evidence)
    values (p_run, x.org, 'specialty', 'benign_destruction', format('%s encounters with 17110 and 17111 together', v_17110),
      '17110 and 17111 are not billed together on the same date.', 'compliance', 'medium', 0,
      jsonb_build_object('rule', '8.12 benign destruction', 'encounters', v_17110));
  end if;
  return jsonb_build_object('two_primary_biopsies', v_bx, 'code_17004_with_17000', v_17004, 'units_17003_over_13', v_17003,
    'code_17110_with_17111', v_17110, 'note', 'Rules must be validated by the coding lead before launch.');
end $$;

-- =====================================================================
-- Engines that need data or APIs not available yet
-- =====================================================================
create or replace function public.engine_exclusion(p_run uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from ref_leie) then
    return jsonb_build_object('skipped', 'OIG LEIE file not loaded yet (refresh-leie job). SAM check needs API key.');
  end if;
  return jsonb_build_object('skipped', 'Exclusion matching not enabled in this build');
end $$;

create or replace function public.engine_enrollment(p_run uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  return jsonb_build_object('skipped', 'Needs NPPES / PECOS lookup (Edge Function, coming next)');
end $$;

create or replace function public.engine_workflow(p_run uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare x record;
begin
  select * into x from _run_ctx(p_run);
  if not exists (select 1 from questionnaire_responses where org_id = x.org) then
    return jsonb_build_object('skipped', 'Workflow questionnaire not answered yet');
  end if;
  return jsonb_build_object('skipped', 'Workflow scoring not enabled in this build');
end $$;

-- =====================================================================
-- 10.4 / 10.5 SCORING
-- =====================================================================
create or replace function public.score_audit(p_run uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare x record; m jsonb; v_totals jsonb; v_head numeric; v_comp jsonb;
begin
  select * into x from _run_ctx(p_run);
  select jsonb_object_agg(engine, coalesce(metrics, '{}')) into m from engine_jobs where run_id = p_run;

  v_totals := jsonb_build_object(
    'recoverable_denials_usd',        coalesce((m->'denials'->>'recoverable_usd')::numeric, 0),
    'preventable_future_denials_usd', coalesce((m->'denials'->>'preventable_future_usd')::numeric, 0),
    'underpayments_usd',              coalesce((m->'underpayment'->>'annualized_usd')::numeric, 0),
    'aged_ar_at_risk_usd',            coalesce((m->'ar'->>'aged_ar_at_risk_usd')::numeric, 0),
    'em_undercoding_usd',             coalesce((select sum(dollar_impact) from findings where run_id = p_run
                                               and engine = 'em_distribution' and direction = 'undercode'), 0),
    'bundling_denials_avoidable_usd', coalesce((m->'ncci'->>'bundling_avoidable_usd')::numeric, 0));
  select sum(value::numeric) into v_head from jsonb_each_text(v_totals);

  select jsonb_build_object(
    'critical', count(*) filter (where severity = 'critical'), 'high', count(*) filter (where severity = 'high'),
    'medium', count(*) filter (where severity = 'medium'), 'low', count(*) filter (where severity = 'low'))
  into v_comp from findings where run_id = p_run and direction in ('compliance', 'overcode');

  -- priority = 0.5 x financial percentile + 0.5 x severity score (PRD 10.5)
  update findings f set priority_score = greatest(1, least(100, round(
      0.5 * coalesce(s.fin, 0) + 0.5 * case f.severity when 'critical' then 100 when 'high' then 75
                                              when 'medium' then 50 when 'low' then 25 else 0 end)))
  from (select id, case when dollar_impact > 0 then 100 * percent_rank() over (partition by (dollar_impact > 0) order by dollar_impact) end fin
        from findings where run_id = p_run) s
  where f.id = s.id;
  -- confirmed exclusions always rank first (fixes the gap found in PRD 10.5)
  update findings set priority_score = 100 where run_id = p_run and engine = 'exclusion' and severity = 'critical';

  update findings set fix_recommendation = case
      when engine = 'denials' and category = 'eligibility' then 'Run real-time eligibility checks before every visit.'
      when engine = 'denials' and category = 'prior_auth' then 'Track prior authorizations in a log with expiry dates.'
      when engine = 'denials' and category = 'missing_info' then 'Add claim scrubber rules for required fields before submission.'
      when engine = 'denials' and category = 'medical_necessity' then 'Check diagnosis-to-procedure coverage (LCD) before billing.'
      when engine = 'denials' and category = 'duplicate' then 'Block resubmission of already-billed lines in the PM system.'
      when engine = 'denials' and category = 'timely_filing' then 'Submit claims within 5 days of the visit; monitor filing deadlines.'
      when engine = 'denials' then 'Work denials within 7 days and appeal the recoverable ones.'
      when engine = 'underpayment' then 'Send the underpaid-line list to the payer for reprocessing.'
      when engine = 'ar' then 'Set weekly A/R follow-up on balances over 60 days.'
      when engine = 'ncci' and category = 'ptp_missing_modifier' then 'Add modifier 25 only when a separate E/M is documented; scrub pairs before billing.'
      when engine = 'ncci' then 'Correct unit counts and code pairs before submission.'
      when engine = 'modifiers' then 'Audit a sample of modifier 25 visits for separate documentation.'
      when engine = 'em_distribution' then 'Request a documentation audit (Tier 2) to confirm E/M levels.'
      when engine = 'icd10' then 'Code to the highest specificity and link a diagnosis to every line.'
      when engine = 'hygiene' then 'Fix charge-entry workflow and add duplicate checks.'
      when engine = 'specialty' then 'Coder education on dermatology procedure coding rules.'
      else 'Review with your billing team.' end
  where run_id = p_run;

  update audit_runs set totals = v_totals || jsonb_build_object('headline_usd', round(v_head, 2), 'compliance_items', v_comp,
         'label', 'Estimated annual revenue opportunity. All dollar amounts are estimates.')
  where id = p_run;
  return v_totals;
end $$;

-- =====================================================================
-- Orchestration
-- =====================================================================
create or replace function public.run_engine(p_run uuid, p_engine text) returns void
language plpgsql security definer set search_path = public as $$
declare v_m jsonb;
begin
  update engine_jobs set status = 'running', started_at = now(), attempts = attempts + 1, error = null
   where run_id = p_run and engine = p_engine;
  begin
    delete from findings where run_id = p_run and engine = p_engine;
    execute format('select public.engine_%s($1)', p_engine) into v_m using p_run;
    update engine_jobs set status = case when v_m ? 'skipped' then 'skipped' else 'done' end,
           metrics = v_m, error = v_m->>'skipped', finished_at = now(),
           ref_versions = (select jsonb_object_agg(t, v) from (values
             ('ncci_ptp', (select max(version) from ref_ncci_ptp)), ('ncci_mue', (select max(version) from ref_ncci_mue)),
             ('mpfs', (select max(version) from ref_mpfs)), ('em_benchmarks', (select max(version) from ref_em_benchmarks)),
             ('icd10', (select max(version) from ref_icd10))) as rv(t, v))
     where run_id = p_run and engine = p_engine;
  exception when others then
    update engine_jobs set status = 'failed', error = sqlerrm, finished_at = now()
     where run_id = p_run and engine = p_engine;
  end;
end $$;

create or replace function public.start_audit() returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_org uuid := public.my_org_id(); v_run uuid; v_start date; v_end date; v_missing text[]; v_known numeric; e text;
  v_engines text[] := array['denials','ar','ncci','underpayment','em_distribution','modifiers','icd10',
                            'hygiene','specialty','exclusion','enrollment','workflow'];
begin
  if v_org is null or not public.is_org_owner(v_org) then
    raise exception 'Only the practice owner can run the audit';
  end if;
  select array_agg(t) into v_missing from unnest(array['charge_detail','payment_detail','ar_aging']) t
   where not exists (select 1 from files f where f.org_id = v_org and f.detected_type = t and f.status = 'parsed');
  if v_missing is not null then
    raise exception 'Please upload and process these reports first: %', array_to_string(v_missing, ', ');
  end if;
  select min(dos), max(dos) into v_start, v_end from claims where org_id = v_org;
  select 100.0 * coalesce(sum(cl.charge) filter (where py.payer_type is not null and py.payer_type <> 'other'), 0)
         / nullif(sum(cl.charge), 0) into v_known
  from claim_lines cl join claims c on c.id = cl.claim_id left join payers py on py.id = c.payer_id where cl.org_id = v_org;
  if coalesce(v_known, 0) < 95 then
    raise exception 'Payer type is known for only % percent of claim dollars (need 95 percent). Please set payer types in Settings.', round(coalesce(v_known, 0), 1);
  end if;

  insert into audit_runs (org_id, tier, status, period_start, period_end, started_at)
  values (v_org, 1, 'running', v_start, v_end, now()) returning id into v_run;
  insert into engine_jobs (run_id, org_id, engine) select v_run, v_org, unnest(v_engines);

  foreach e in array v_engines loop
    perform public.run_engine(v_run, e);
  end loop;

  update audit_runs set status = 'scoring' where id = v_run;
  perform public.score_audit(v_run);
  update audit_runs set status = 'complete', finished_at = now(),
         totals = totals || jsonb_build_object('data_warning',
           case when v_end - v_start + 1 < 90 then 'Less than 90 days of data: results are less reliable.' end)
   where id = v_run;

  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), v_org, 'start_audit', 'audit_runs', v_run);
  return v_run;
end $$;

-- ---------- permissions ----------------------------------------------
do $$
declare f text;
begin
  foreach f in array array['engine_denials','engine_ar','engine_ncci','engine_underpayment','engine_em_distribution',
    'engine_modifiers','engine_icd10','engine_hygiene','engine_specialty','engine_exclusion','engine_enrollment',
    'engine_workflow','score_audit'] loop
    execute format('revoke all on function public.%I(uuid) from public, anon, authenticated', f);
  end loop;
end $$;
revoke all on function public.run_engine(uuid, text) from public, anon, authenticated;
revoke all on function public._run_ctx(uuid) from public, anon, authenticated;
revoke all on function public.line_expected_allowed(uuid, uuid, text, numeric, numeric) from public, anon, authenticated;
revoke all on function public.start_audit() from public, anon;
grant execute on function public.start_audit() to authenticated;
