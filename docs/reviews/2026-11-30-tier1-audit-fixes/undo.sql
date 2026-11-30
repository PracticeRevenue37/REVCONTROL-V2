-- Exact UNDO for 0178_tier1_audit_accuracy_fixes.sql
-- STATUS: UNAPPLIED rollback companion. Restores all 9 functions to exact pre-0178 MD5 hashes,
-- removes only the 8 added audiology PTP rows, and restores fix_templates, specialty_rules,
-- and Practice "Test" payer_type rows.

BEGIN;

-- 1. Remove only the 8 audiology NCCI PTP pairs added by 0178
DELETE FROM public.ref_ncci_ptp
WHERE version = 'NCCI PTP 2026Q4 v323r0 practitioner (audiology)';

-- 2. Restore Practice "Test" payer_types (TEST org only)
UPDATE public.payers
SET payer_type = 'medicare_advantage'
WHERE id = 'f0916d74-2d8e-440b-a7e7-8ffe04b1a3de'
  AND org_id = 'a1420113-ad74-4ab1-94ff-d54199bae44e';

UPDATE public.payers
SET payer_type = 'medicare'
WHERE id = '49ae457c-136d-4884-b343-09e3b064e39c'
  AND org_id = 'a1420113-ad74-4ab1-94ff-d54199bae44e';

-- 3. Restore fix_templates and specialty_rules
UPDATE public.fix_templates
SET text = 'Coder education on dermatology procedure coding rules.', updated_at = now()
WHERE engine = 'specialty' AND category = '*';

UPDATE public.fix_templates
SET text = 'Track prior authorizations in a log with expiry dates.', updated_at = now()
WHERE engine = 'denials' AND category = 'prior_auth';

DELETE FROM public.fix_templates
WHERE (engine, category) IN (
  ('ncci', 'ptp_paid_bundled'),
  ('icd10', 'dx_procedure_mismatch'),
  ('icd10', 'unspecified_primary_dx'),
  ('hygiene', 'charge_lag_spike'),
  ('hygiene', 'unresponded_claims')
);

UPDATE public.specialty_rules
SET definition = jsonb_set(
  definition,
  '{fix}',
  to_jsonb('Request a retro-authorization where the plan allows it, and check authorization before every fitting.'::text)
)
WHERE rule_key = 'hearing_aid_prior_auth';

-- 4. Restore exact baseline function definitions
CREATE OR REPLACE FUNCTION public.build_report_payload(p_run uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  run record; o record; m jsonb; t jsonb; v_payload jsonb; v_findings jsonb; v_checks jsonb; v_scorecards jsonb;
  v_trend jsonb; v_ar jsonb; v_kpis jsonb; v_max_den numeric; v_den_bench numeric := get_setting('denials.medium_rate_pct', 5);
  v_excl jsonb;
begin
  PERFORM public.summit_audit_context(p_run);
  select * into run from audit_runs where id = p_run;
  if run is null then raise exception 'Run not found'; end if;
  select * into o from organizations where id = run.org_id;
  select coalesce(jsonb_object_agg(engine, coalesce(metrics, '{}')), '{}') into m from engine_jobs where run_id = p_run;
  t := coalesce(run.totals, '{}');
  select max((x->>'denial_rate_lines_pct')::numeric) into v_max_den
  from jsonb_array_elements(coalesce(m->'denials'->'by_payer', '[]')) x where (x->>'lines')::int >= get_setting('denials.min_lines', 50);
  v_kpis := jsonb_build_array(
    jsonb_build_object('key','denial_rate','label','Highest payer denial rate','unit','%','value', v_max_den,
      'benchmark', format('under %s%%', v_den_bench),
      'status', case when v_max_den is null then 'na' when v_max_den <= v_den_bench then 'good'
                     when v_max_den <= get_setting('denials.high_rate_pct', 10) then 'fair' else 'poor' end),
    jsonb_build_object('key','days_in_ar','label','Days in A/R','unit','days','value', m->'ar'->'days_in_ar',
      'benchmark', format('under %s days', get_setting('ar.days_good', 35)),
      'status', case when m->'ar'->'days_in_ar' is null or jsonb_typeof(m->'ar'->'days_in_ar') = 'null' then 'na'
                     when (m->'ar'->>'days_in_ar')::numeric < get_setting('ar.days_good', 35) then 'good'
                     when (m->'ar'->>'days_in_ar')::numeric <= get_setting('ar.days_fair', 50) then 'fair' else 'poor' end),
    jsonb_build_object('key','net_collection_rate','label','Net collection rate','unit','%','value', m->'ar'->'net_collection_rate_pct',
      'benchmark', format('%s%% or higher', get_setting('ar.ncr_target_pct', 96)),
      'status', case when jsonb_typeof(m->'ar'->'net_collection_rate_pct') is distinct from 'number' then 'na'
                     when (m->'ar'->>'net_collection_rate_pct')::numeric >= get_setting('ar.ncr_target_pct', 96) then 'good'
                     when (m->'ar'->>'net_collection_rate_pct')::numeric >= get_setting('ar.ncr_target_pct', 96) - 6 then 'fair' else 'poor' end),
    jsonb_build_object('key','ar_over_90','label','A/R over 90 days','unit','%','value', m->'ar'->'ar_over_90_pct',
      'benchmark', format('under %s%%', get_setting('ar.over90_target_pct', 15)),
      'status', case when jsonb_typeof(m->'ar'->'ar_over_90_pct') is distinct from 'number' then 'na'
                     when (m->'ar'->>'ar_over_90_pct')::numeric < get_setting('ar.over90_target_pct', 15) then 'good'
                     when (m->'ar'->>'ar_over_90_pct')::numeric < get_setting('ar.over90_target_pct', 15) + 10 then 'fair' else 'poor' end));
  select coalesce(jsonb_agg(t2 order by t2.month), '[]') into v_trend from (
    select mth as month, sum(charges) charges, sum(payments) payments from (
      select to_char(date_trunc('month', c.dos), 'YYYY-MM') mth, sum(cl.charge) charges, 0::numeric payments
      from claim_lines cl join claims c on c.id = cl.claim_id
      where c.org_id = run.org_id and c.dos between run.period_start and run.period_end group by 1
      union all
      select to_char(date_trunc('month', coalesce(r.check_date, c.dos)), 'YYYY-MM'), 0, sum(r.paid)
      from remits r join claim_lines cl on cl.id = r.claim_line_id join claims c on c.id = cl.claim_id
      where r.org_id = run.org_id and c.dos between run.period_start and run.period_end group by 1) u
    group by mth) t2;
  select coalesce(jsonb_agg(jsonb_build_object('bucket', b, 'balance', coalesce(s.bal, 0)) order by ord), '[]') into v_ar
  from (values ('0-30',1),('31-60',2),('61-90',3),('91-120',4),('120+',5)) v(b, ord)
  left join (select bucket, sum(balance) bal from ar_snapshots where org_id = run.org_id
             and as_of = (select max(as_of) from ar_snapshots where org_id = run.org_id) group by bucket) s on s.bucket = v.b;
  select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'engine', f.engine, 'category', f.category, 'title', f.title,
           'detail', f.detail, 'severity', f.severity, 'direction', f.direction, 'dollar_impact', f.dollar_impact,
           'priority', f.priority_score, 'fix', f.fix_recommendation, 'provider', pr.full_name, 'provider_id', f.provider_id,
           'status', f.status)
         order by f.priority_score desc nulls last, f.dollar_impact desc), '[]')
    into v_findings
  from findings f left join providers pr on pr.id = f.provider_id
  where f.run_id = p_run and f.status <> 'qa_rejected' and not (f.engine = 'exclusion' and f.category = 'pending_review');
  select coalesce(jsonb_agg(jsonb_build_object('engine', j.engine, 'status', j.status,
           'message', case when j.status = 'skipped' then coalesce(j.error, 'Not enough data to assess')
                           when j.status = 'failed' then 'Not enough data to assess' end) order by j.engine), '[]')
    into v_checks from engine_jobs j where j.run_id = p_run;
  select coalesce(jsonb_agg(jsonb_build_object('name', c.subject_name, 'type', c.subject_type, 'source', c.source,
           'result', case when c.result = 'clear' or c.review_decision = 'cleared' then 'clear'
                          when c.review_decision = 'confirmed' then 'confirmed_match' else 'under_review' end,
           'checked_at', c.checked_at, 'data_version', c.data_version) order by c.subject_name), '[]')
    into v_excl from exclusion_checks c where c.run_id = p_run;
  select coalesce(jsonb_agg(sc order by sc->>'name'), '[]') into v_scorecards from (
    select jsonb_build_object('provider_id', pr.id, 'name', pr.full_name, 'specialty', coalesce(pr.specialty, o.specialty),
      'em_distribution', (select jsonb_agg(e) from jsonb_array_elements(coalesce(m->'em_distribution'->'providers', '[]')) e
                          where e->>'provider_id' = pr.id::text),
      'mod25_rate_pct', (select (e->>'mod25_rate_pct')::numeric from jsonb_array_elements(coalesce(m->'modifiers'->'mod25_by_provider', '[]')) e
                         where e->>'provider_id' = pr.id::text),
      'unspecified_dx_pct', (select (e->>'unspecified_pct')::numeric from jsonb_array_elements(coalesce(m->'icd10'->'unspecified_by_provider', '[]')) e
                             where e->>'provider_id' = pr.id::text),
      'top_issues', (select coalesce(jsonb_agg(jsonb_build_object('title', f.title, 'severity', f.severity, 'dollar_impact', f.dollar_impact)), '[]')
                     from (select * from findings f where f.run_id = p_run and f.provider_id = pr.id and f.status <> 'qa_rejected'
                           order by f.priority_score desc nulls last limit 3) f),
      'dollars_missed', (select coalesce(sum(dollar_impact), 0) from findings f where f.run_id = p_run and f.provider_id = pr.id
                         and f.direction in ('undercode','lost_revenue') and f.status <> 'qa_rejected'),
      'dollars_at_risk', (select coalesce(sum(dollar_impact), 0) from findings f where f.run_id = p_run and f.provider_id = pr.id
                          and f.direction = 'overcode' and f.status <> 'qa_rejected'),
      'education_focus', (select case f.engine when 'modifiers' then 'Modifier 25 and 59 documentation'
                                  when 'em_distribution' then 'E/M level selection (MDM or time)'
                                  when 'icd10' then 'Diagnosis specificity and linking'
                                  when 'ncci' then 'NCCI bundling rules'
                                  when 'specialty' then 'Dermatology procedure coding'
                                  when 'chart_review' then 'Documentation to support the codes billed'
                                  when 'enrollment' then 'Enrollment and credentialing'
                                  else 'Billing workflow' end
                          from findings f where f.run_id = p_run and f.provider_id = pr.id order by f.priority_score desc nulls last limit 1),
      'accuracy_note', case when run.tier = 1 then 'Coding accuracy requires the documentation audit (Tier 2).' end) sc
    from providers pr where pr.org_id = run.org_id and coalesce(pr.active, true)) s;
  v_payload := jsonb_build_object(
    'meta', jsonb_build_object('run_id', run.id, 'tier', run.tier, 'practice', o.name, 'specialty', o.specialty,
      'period_start', run.period_start, 'period_end', run.period_end, 'generated_at', now(),
      'data_warning', t->>'data_warning', 'baseline_run_id', run.baseline_run_id,
      'ref_versions', (select ref_versions from engine_jobs where run_id = p_run and ref_versions is not null limit 1)),
    'headline', jsonb_build_object('usd', coalesce((t->>'headline_usd')::numeric, 0),
      'label', 'Estimated annual revenue opportunity',
      'buckets', jsonb_build_object(
        'recoverable_denials_usd', coalesce((t->>'recoverable_denials_usd')::numeric, 0),
        'preventable_future_denials_usd', coalesce((t->>'preventable_future_denials_usd')::numeric, 0),
        'underpayments_usd', coalesce((t->>'underpayments_usd')::numeric, 0),
        'aged_ar_at_risk_usd', coalesce((t->>'aged_ar_at_risk_usd')::numeric, 0),
        'em_undercoding_usd', coalesce((t->>'em_undercoding_usd')::numeric, 0),
        'bundling_denials_avoidable_usd', coalesce((t->>'bundling_denials_avoidable_usd')::numeric, 0)),
      'compliance', coalesce(t->'compliance_items', '{}')),
    'kpis', v_kpis,
    'revenue_cycle', jsonb_build_object('status', case when m->'ar' ? 'skipped' then 'insufficient_data' else 'ok' end,
      'ar_as_of', m->'ar'->'as_of', 'total_ar', m->'ar'->'total_ar', 'ar_buckets', v_ar,
      'ar_by_payer', coalesce(m->'ar'->'buckets', '[]'), 'collections_trend', v_trend),
    'denials', jsonb_build_object('status', case when m->'denials' ? 'skipped' then 'insufficient_data' else 'ok' end,
      'by_payer', coalesce(m->'denials'->'by_payer', '[]'), 'top_reasons', coalesce(m->'denials'->'top_reasons', '[]'),
      'trend', coalesce(m->'denials'->'trend', '[]'), 'preventable_share_pct', m->'denials'->'preventable_share_pct',
      'recoverable_usd', m->'denials'->'recoverable_usd', 'timely_filing_lines', m->'denials'->'timely_filing_lines'),
    'underpayments', jsonb_build_object('calculation_lines', public.contract_report_evidence(p_run),'lines', m->'underpayment'->'underpaid_lines',
      'period_usd', m->'underpayment'->'period_variance_usd', 'annualized_usd', m->'underpayment'->'annualized_usd',
      'by_payer', coalesce(m->'underpayment'->'by_payer', '[]'), 'by_cpt', coalesce(m->'underpayment'->'by_cpt', '[]'),
      'payers_without_contract', coalesce(m->'underpayment'->'payers_without_contract', '[]'), 'note', m->'underpayment'->'note'),
    'coding', jsonb_build_object('em', coalesce(m->'em_distribution'->'providers', '[]'),
      'mod25', coalesce(m->'modifiers'->'mod25_by_provider', '[]'), 'mod25_practice_pct', m->'modifiers'->'mod25_practice_pct',
      'mod25_threshold_pct', m->'modifiers'->'mod25_review_threshold_pct', 'mod59', coalesce(m->'modifiers'->'mod59_by_provider', '[]'),
      'global_period_lines', m->'modifiers'->'global_period_lines', 'note', m->'em_distribution'->'note'),
    'bundling', jsonb_build_object('status', case when m->'ncci' ? 'skipped' then 'insufficient_data' else 'ok' end,
      'ptp_pairs_without_modifier', m->'ncci'->'ptp_pairs_without_modifier',
      'bundling_avoidable_usd', m->'ncci'->'bundling_avoidable_usd', 'mue_encounters', m->'ncci'->'mue_encounters',
      'findings', (select coalesce(jsonb_agg(jsonb_build_object('title', title, 'severity', severity, 'dollar_impact', dollar_impact)), '[]')
                   from findings where run_id = p_run and engine = 'ncci')),
    'compliance', jsonb_build_object(
      'exclusion', jsonb_build_object('status', case when m->'exclusion' ? 'skipped' then 'insufficient_data' else 'ok' end,
        'message', m->'exclusion'->>'skipped', 'people', v_excl, 'leie_version', m->'exclusion'->'leie_version'),
      'enrollment', jsonb_build_object('providers', coalesce(m->'enrollment'->'providers', '[]'), 'note', m->'enrollment'->'note')),
    'workflow', coalesce(m->'workflow', '{}'),
    'scorecards', v_scorecards,
    'action_plan', (select coalesce(jsonb_agg(f), '[]') from (select f from jsonb_array_elements(v_findings) f limit 10) s),
    'findings', v_findings,
    'checks', v_checks,
    'disclaimer', 'This report is based on a limited screening sample and data provided by the practice. Findings identify potential areas of risk and opportunity and are not a determination of overpayment, fraud, or legal liability. Dollar amounts are estimates. Practices with potential overpayment findings should consult qualified healthcare counsel before taking action.');
  if run.tier = 2 then
    v_payload := v_payload || public.tier2_payload(p_run);
  end if;
  return v_payload;
end $function$;

CREATE OR REPLACE FUNCTION public.engine_denials(p_run uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
end $function$;

CREATE OR REPLACE FUNCTION public.engine_hygiene(p_run uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  x record; r record; v_dup int; v_nonpi int; v_lag jsonb := '[]'; v_lim numeric := get_setting('hygiene.charge_lag_days', 5);
  v_tf int := 0; v_share numeric := get_setting('hygiene.filing_risk_share', 0.8); v_credit numeric; v_pos int := 0;
  v_facility text[] := array['19','21','22','23','24','26','31','34','51','52','53','56','61'];
  v_skipped jsonb := '[]';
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
  select count(*) into v_tf from claims c left join payers py on py.id = c.payer_id
   where c.org_id = x.org and c.dos between x.d_start and x.d_end and c.claim_created is not null
     and (c.claim_created - c.dos) > v_share * get_setting('hygiene.filing_limit_days.' ||
         case when py.payer_type in ('medicare','medicare_advantage') then 'medicare'
              when py.payer_type in ('medicaid','medicaid_mco') then 'medicaid'
              when py.payer_type = 'commercial' then 'commercial' else 'other' end, 90);
  if v_tf > 0 then
    insert into findings (run_id, org_id, engine, category, title, detail, direction, severity, dollar_impact, evidence)
    values (p_run, x.org, 'hygiene', 'timely_filing_risk', format('%s claims submitted close to the filing deadline', v_tf),
      format('Days from visit to submission were over %s%% of the payer filing limit.', round(v_share * 100)),
      'compliance', 'medium', 0, jsonb_build_object('rule', '8.11 timely filing risk', 'claims', v_tf));
  end if;
  if not exists (select 1 from claims where org_id = x.org and claim_created is not null) then
    v_skipped := v_skipped || '"timely filing risk (no claim created/submission date in the data)"'::jsonb;
  end if;
  select coalesce(sum(balance), 0) into v_credit from ar_snapshots
   where org_id = x.org and balance < 0 and as_of = (select max(as_of) from ar_snapshots where org_id = x.org);
  if v_credit < 0 then
    insert into findings (run_id, org_id, engine, category, title, detail, direction, severity, dollar_impact, evidence)
    values (p_run, x.org, 'hygiene', 'credit_balance', format('Credit balances of $%s in A/R', abs(v_credit)),
      'Negative balances can be overpayments that must be refunded. Review them with your billing team.',
      'compliance', 'high', 0, jsonb_build_object('rule', '8.11 negative A/R balances', 'credit_usd', abs(v_credit)));
  end if;
  if exists (select 1 from locations where org_id = x.org and pos_default is not null) then
    select count(*) into v_pos from claims c
     where c.org_id = x.org and c.dos between x.d_start and x.d_end and c.pos is not null
       and exists (select 1 from provider_locations pl join locations lo on lo.id = pl.location_id
                   where pl.provider_id = c.provider_id and lo.pos_default is not null)
       and not exists (select 1 from provider_locations pl join locations lo on lo.id = pl.location_id
                       where pl.provider_id = c.provider_id and lo.pos_default is not null
                         and (lo.pos_default = any(v_facility)) = (c.pos = any(v_facility)));
    if v_pos > 0 then
      insert into findings (run_id, org_id, engine, category, title, detail, direction, severity, dollar_impact, evidence)
      values (p_run, x.org, 'hygiene', 'pos_mismatch', format('%s claims with a place of service that does not match the location', v_pos),
        'Facility POS billed where the provider only works in an office (or the reverse) changes the payment rate.',
        'compliance', 'medium', 0, jsonb_build_object('rule', '8.11 POS vs location facility type', 'claims', v_pos));
    end if;
  else
    v_skipped := v_skipped || '"POS mismatch (set place of service on your locations)"'::jsonb;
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
    v_lag := v_lag || jsonb_build_object('provider_id', r.id, 'provider', r.full_name, 'median_days', r.med);
    if r.med > v_lim then
      insert into findings (run_id, org_id, engine, category, title, detail, provider_id, direction, severity, dollar_impact, evidence)
      values (p_run, x.org, 'hygiene', 'charge_lag', format('%s: charges entered %s days after the visit (median)', r.full_name, r.med),
        format('Target is %s days or less. Slow charge entry delays payment and risks timely-filing denials.', v_lim),
        r.id, 'info', 'low', 0, jsonb_build_object('rule', '8.11 median DOS -> claim creation', 'median_days', r.med));
    end if;
  end loop;
  return jsonb_build_object('duplicate_lines', v_dup, 'claims_missing_provider', v_nonpi, 'charge_lag', v_lag,
    'timely_filing_risk_claims', v_tf, 'credit_balance_usd', abs(v_credit), 'pos_mismatch_claims', v_pos,
    'skipped_checks', v_skipped);
end $function$;

CREATE OR REPLACE FUNCTION public.engine_icd10(p_run uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE x record;r record;v_missing int;v_out jsonb:='[]';v_pct numeric;v_lim numeric:=get_setting('hygiene.unspecified_pct',20);v_ref int;v_invalid int:=0;v_lcd int:=0;v_lcd_usd numeric:=0;v_has_lcd boolean;
BEGIN
SELECT * INTO x FROM _run_ctx(p_run);
SELECT count(*) INTO v_missing FROM v_audit_lines WHERE org_id=x.org AND dos BETWEEN x.d_start AND x.d_end AND cardinality(icd10)=0;
IF v_missing>0 THEN INSERT INTO findings(run_id,org_id,engine,category,title,detail,direction,severity,dollar_impact,evidence) VALUES(p_run,x.org,'icd10','missing_dx',format('%s lines billed with no diagnosis',v_missing),'Every service line needs a linked diagnosis code.','compliance','high',0,jsonb_build_object('rule','8.10 claim line with no diagnosis pointer','lines',v_missing)); END IF;
FOR r IN SELECT pr.id,pr.full_name,count(*) n,count(*) FILTER(WHERE EXISTS(SELECT 1 FROM ref_icd10_release_codes i JOIN ref_icd10_releases rel ON rel.id=i.release_id WHERE rel.status='active' AND rel.effective_from<=l.dos AND (rel.effective_until IS NULL OR l.dos<rel.effective_until) AND i.code=ANY(l.icd10) AND i.is_unspecified)) nu FROM v_audit_lines l JOIN providers pr ON pr.id=l.provider_id WHERE l.org_id=x.org AND l.dos BETWEEN x.d_start AND x.d_end AND cardinality(l.icd10)>0 GROUP BY pr.id,pr.full_name LOOP
v_pct:=round(100.0*r.nu/r.n,2);v_out:=v_out||jsonb_build_object('provider_id',r.id,'provider',r.full_name,'lines',r.n,'unspecified_pct',v_pct);
IF v_pct>v_lim THEN INSERT INTO findings(run_id,org_id,engine,category,title,detail,provider_id,direction,severity,dollar_impact,evidence) VALUES(p_run,x.org,'icd10','unspecified_dx',format('%s uses unspecified diagnosis codes on %s%% of lines',r.full_name,v_pct),format('Over %s%% is a flag. Unspecified codes can trigger medical-necessity denials.',v_lim),r.id,'compliance','medium',0,jsonb_build_object('rule','8.10 share of lines with is_unspecified dx','lines',r.n,'unspecified',r.nu)); END IF; END LOOP;
SELECT coalesce(max(row_count),0) INTO v_ref FROM ref_icd10_releases WHERE status='active';
IF v_ref>=10000 THEN SELECT count(*) INTO v_invalid FROM v_audit_lines l CROSS JOIN LATERAL unnest(l.icd10) dx WHERE l.org_id=x.org AND l.dos BETWEEN x.d_start AND x.d_end AND NOT EXISTS(SELECT 1 FROM ref_icd10_release_codes i JOIN ref_icd10_releases rel ON rel.id=i.release_id WHERE rel.status='active' AND rel.effective_from<=l.dos AND (rel.effective_until IS NULL OR l.dos<rel.effective_until) AND i.code=dx AND coalesce(i.billable,true));
IF v_invalid>0 THEN INSERT INTO findings(run_id,org_id,engine,category,title,detail,direction,severity,dollar_impact,evidence) VALUES(p_run,x.org,'icd10','invalid_dx',format('%s diagnosis codes not valid on the date of service',v_invalid),'Deleted, header-only (not billable) or not-yet-effective ICD-10 codes are denied.','compliance','high',0,jsonb_build_object('rule','8.10 ICD-10 valid and billable on DOS','codes',v_invalid,'reference_version',(SELECT string_agg(id,', ' ORDER BY effective_from) FROM ref_icd10_releases WHERE status='active' AND effective_from<=x.d_end AND (effective_until IS NULL OR effective_until>x.d_start)))); END IF; END IF;
v_has_lcd:=EXISTS(SELECT 1 FROM ref_lcd_codes);
IF v_has_lcd THEN SELECT count(*),coalesce(sum(CASE WHEN l.denied THEN l.charge ELSE line_expected_allowed(x.org,l.payer_id,l.cpt,l.units,l.charge) END),0) INTO v_lcd,v_lcd_usd FROM v_audit_lines l WHERE l.org_id=x.org AND l.dos BETWEEN x.d_start AND x.d_end AND l.payer_type='medicare' AND EXISTS(SELECT 1 FROM ref_lcd_codes c WHERE c.cpt=l.cpt AND c.covered) AND NOT EXISTS(SELECT 1 FROM ref_lcd_codes c WHERE c.cpt=l.cpt AND c.covered AND replace(c.icd10,'.','')=ANY(l.icd10));
IF v_lcd>0 THEN INSERT INTO findings(run_id,org_id,engine,category,title,detail,direction,severity,dollar_impact,evidence) VALUES(p_run,x.org,'icd10','lcd',format('%s Medicare lines without a covered diagnosis for the LCD',v_lcd),format('Medical necessity risk: none of the billed diagnoses are on the LCD covered list. At-risk dollars: $%s.',round(v_lcd_usd,2)),'compliance','medium',0,jsonb_build_object('rule','8.10 LCD covered diagnosis list','lines',v_lcd,'at_risk_usd',round(v_lcd_usd,2))); END IF; END IF;
RETURN jsonb_build_object('missing_dx_lines',v_missing,'unspecified_by_provider',v_out,'validity_check',CASE WHEN v_ref<10000 THEN 'skipped: full ICD-10 file not loaded' ELSE 'done' END,'invalid_codes',v_invalid,'lcd_check',CASE WHEN v_has_lcd THEN 'done' ELSE 'skipped: LCD reference not loaded' END,'lcd_lines',v_lcd);
END $function$;

CREATE OR REPLACE FUNCTION public.engine_ncci(p_run uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
end $function$;

CREATE OR REPLACE FUNCTION public.engine_specialty(p_run uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  x record; v_spec text; s record; d jsonb; v_n int; v_usd numeric; v_out jsonb := '{}'; a text[]; b text[]; m text[]; v_scope text;
  v_caps jsonb; v_pairs text[];
begin
  select * into x from _run_ctx(p_run);
  select coalesce(lower(specialty), 'dermatology') into v_spec from organizations where id = x.org;
  if not exists (select 1 from specialty_rules where active and v_spec like specialty || '%') then
    return jsonb_build_object('skipped', 'No rules pack for this specialty yet');
  end if;
  for s in select * from specialty_rules where active and v_spec like specialty || '%' order by rule_key loop
    d := s.definition; v_n := 0; v_usd := 0;
    a := array(select jsonb_array_elements_text(coalesce(d->'a', d->'codes')));
    b := array(select jsonb_array_elements_text(coalesce(d->'b', '[]')));
    m := array(select jsonb_array_elements_text(coalesce(d->'modifiers', '[]')));
    v_scope := coalesce(d->>'scope', 'patient_dos');
    if d->>'type' = 'max_per_encounter' then
      select count(*) into v_n from (select claim_id from v_audit_lines where org_id = x.org and dos between x.d_start and x.d_end
        and cpt = any(a) group by claim_id having count(*) > (d->>'max')::int) t;
    elsif d->>'type' in ('not_together', 'together_without_modifier') then
      -- audiology bundling: when the NCCI PTP table has pairs for these codes, use only those pairs
      if coalesce((d->>'use_ncci')::boolean, false) then
        v_pairs := array(select distinct case when e.col1 = any(a) then e.col2 else e.col1 end from ref_ncci_ptp e
          where (e.col1 = any(a) and e.col2 = any(b)) or (e.col2 = any(a) and e.col1 = any(b)));
        if cardinality(v_pairs) > 0 then b := v_pairs; end if;
      end if;
      select count(*) into v_n from (
        select 1 from v_audit_lines where org_id = x.org and dos between x.d_start and x.d_end and (cpt = any(a) or cpt = any(b))
        group by case when v_scope = 'claim' then claim_id::text else patient_hash || dos::text ||
                   case when v_scope = 'patient_dos_provider' then coalesce(provider_id::text, '') else '' end end
        having bool_or(cpt = any(a)) and bool_or(cpt = any(b))
           and (d->>'type' = 'not_together' or not bool_or(cpt = any(b) and modifiers && m))) t;
    elsif d->>'type' = 'units_max' then
      select count(*) into v_n from v_audit_lines where org_id = x.org and dos between x.d_start and x.d_end
        and cpt = any(a) and units > (d->>'max')::numeric;
    elsif d->>'type' = 'dx_only' then
      select count(*) into v_n from v_audit_lines where org_id = x.org and dos between x.d_start and x.d_end
        and cpt = any(a) and cardinality(icd10) > 0 and payer_type is distinct from 'self_pay'
        and icd10 <@ array(select jsonb_array_elements_text(d->'only_dx'));
    elsif d->>'type' = 'requires_modifier' then
      select count(*) into v_n from v_audit_lines where org_id = x.org and dos between x.d_start and x.d_end
        and cpt = any(a) and not (modifiers && m);
    elsif d->>'type' = 'flag_codes' then
      select count(*) into v_n from v_audit_lines where org_id = x.org and dos between x.d_start and x.d_end and cpt = any(a);

    -- ---------------- audiology rule types (codes may use LIKE patterns, e.g. V5%)
    elsif d->>'type' = 'payer_codes_without_modifier' then
      -- e.g. hearing aids billed to Medicare without GY (statutorily excluded)
      select count(*), coalesce(sum(charge), 0) into v_n, v_usd from v_audit_lines
        where org_id = x.org and dos between x.d_start and x.d_end and cpt like any(a)
          and payer_type = d->>'payer_type' and not (coalesce(modifiers, '{}') && m);
    elsif d->>'type' = 'modifier_without_secondary' then
      -- e.g. GY used on Medicare hearing-aid lines when the patient has no other payer on file
      select count(*) into v_n from v_audit_lines l
        where l.org_id = x.org and l.dos between x.d_start and x.d_end and l.cpt like any(a)
          and l.payer_type = d->>'payer_type' and coalesce(l.modifiers, '{}') && m
          and not exists (select 1 from v_audit_lines o where o.org_id = x.org and o.patient_hash = l.patient_hash
                          and o.payer_type is distinct from d->>'payer_type');
    elsif d->>'type' = 'denied_carc' then
      select count(*), coalesce(sum(coalesce(denied_amount, charge)), 0) into v_n, v_usd from v_audit_lines
        where org_id = x.org and dos between x.d_start and x.d_end and cpt like any(a)
          and denied and denial_carc = any(array(select jsonb_array_elements_text(d->'carcs')));
    elsif d->>'type' = 'benefit_cap' then
      v_caps := coalesce(get_setting_json(d->>'setting', '[]'::jsonb), '[]'::jsonb);
      select count(*), coalesce(sum(total - cap), 0) into v_n, v_usd from (
        select l.patient_hash, py.id, c.cap, sum(l.charge) total
        from v_audit_lines l join payers py on py.id = l.payer_id
        cross join lateral (select (j->>'cap_usd')::numeric cap, coalesce((j->>'years')::int, 1) yrs
                            from jsonb_array_elements(v_caps) j where py.name ~* (j->>'plan_match') limit 1) c
        where l.org_id = x.org and l.cpt like any(a) and l.dos <= x.d_end
          and l.dos > (x.d_end - make_interval(years => c.yrs))::date
        group by l.patient_hash, py.id, c.cap having sum(l.charge) > c.cap) t;
    elsif d->>'type' = 'filing_limit' then
      select count(*), coalesce(sum(charge), 0) into v_n, v_usd from v_audit_lines
        where org_id = x.org and dos between x.d_start and x.d_end and cpt like any(a) and claim_created is not null
          and (claim_created - dos) > get_setting('hygiene.filing_limit_days.' || coalesce(payer_type, 'other'), 90);
    elsif d->>'type' = 'paid_not_posted' then
      -- 835 payments on claims older than the 120+ bucket while the payer's latest A/R aging still carries
      -- at least that much in 120+ (A/R aging is payer-level, so this is flagged for review, no dollar estimate)
      select count(*) into v_n from (
        select l.payer_id, sum(l.charge) chg
        from v_audit_lines l
        join lateral (select s2.as_of, s2.balance from ar_snapshots s2 where s2.org_id = x.org and s2.payer_id = l.payer_id
                      and s2.bucket = '120+' order by s2.as_of desc limit 1) ar on true
        where l.org_id = x.org and l.cpt like any(a) and coalesce(l.paid, 0) > 0 and not l.denied
          and l.dos < ar.as_of - 120 and ar.balance > 0
        group by l.payer_id, ar.balance having ar.balance >= sum(l.charge)) t;
    end if;
    v_out := v_out || jsonb_build_object(s.rule_key, v_n);
    if v_n > 0 then
      insert into findings (run_id, org_id, engine, category, title, detail, direction, severity, dollar_impact, fix_recommendation, evidence)
      values (p_run, x.org, 'specialty', s.rule_key, format(coalesce(d->>'title', s.rule_key || ': %s'), v_n), d->>'detail',
        coalesce(d->>'direction', 'compliance')::finding_direction, s.severity, round(coalesce(v_usd, 0), 2), d->>'fix',
        jsonb_build_object('rule', format('8.12 %s (%s rules v%s)', s.rule_key, s.specialty, s.version), 'count', v_n));
    end if;
  end loop;
  return v_out || jsonb_build_object('note', 'Rules must be validated by the coding lead before launch.');
end $function$;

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

CREATE OR REPLACE FUNCTION public.run_opportunity_totals(p_run uuid)
 RETURNS TABLE(engine text, direction text, dollar_impact numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare o uuid;
begin
  select org_id into o from audit_runs where id = p_run;
  if o is null or not (public.security_session_valid() and public.can_see_phi(o)) then raise exception 'Forbidden' using errcode = '42501'; end if;
  return query select f.engine, f.direction::text, sum(f.dollar_impact) from findings f
    where f.run_id = p_run and not (public.is_practice_user(o) and f.engine = 'exclusion' and f.category = 'pending_review')
    group by 1, 2;
end $function$;

CREATE OR REPLACE FUNCTION public.score_audit(p_run uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  update findings f set priority_score = greatest(1, least(100, round(
      0.5 * coalesce(s.fin, 0) + 0.5 * case f.severity when 'critical' then 100 when 'high' then 75
                                              when 'medium' then 50 when 'low' then 25 else 0 end)))
  from (select id, case when dollar_impact > 0 then 100 * percent_rank() over (partition by (dollar_impact > 0) order by dollar_impact) end fin
        from findings where run_id = p_run) s
  where f.id = s.id;
  update findings set priority_score = 100 where run_id = p_run and engine = 'exclusion' and severity = 'critical';
  update findings set fix_recommendation = public.fix_for(engine, category) where run_id = p_run;
  update audit_runs set totals = coalesce(totals, '{}') || v_totals || jsonb_build_object('headline_usd', round(v_head, 2),
         'compliance_items', v_comp, 'label', 'Estimated annual revenue opportunity. All dollar amounts are estimates.')
  where id = p_run;
  return v_totals;
end $function$;

-- 5. Verify all 9 functions returned to exact pre-0178 baseline hashes
DO $$
DECLARE
  v_expected record;
  v_actual text;
BEGIN
  FOR v_expected IN
    SELECT * FROM (VALUES
      ('build_report_payload',  '39ca6428a879a30c1ae7c1bf4b6f230c'),
      ('engine_denials',        'e6bd1f570130a87ac366d9fb7c5db5c2'),
      ('engine_hygiene',        'c6abc482e3f7ede85328b36b62bc6225'),
      ('engine_icd10',          '886c3c242278c084ae22d822482dbff5'),
      ('engine_ncci',           'c32aca25e3941e112a55b89266070cf6'),
      ('engine_specialty',      '1e3ab5b0fa81a71ff71c12c019c78a6f'),
      ('engine_underpayment',   'e81bc9fe9f86636ecb57e634d482ce82'),
      ('run_opportunity_totals','a61a78838bd899de582dfdd956a4594a'),
      ('score_audit',           'b3e2af83c741773cf299bda31f16554a')
    ) AS t(fn, expected_md5)
  LOOP
    SELECT md5(pg_get_functiondef(p.oid)) INTO v_actual
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = v_expected.fn;
    IF v_actual IS DISTINCT FROM v_expected.expected_md5 THEN
      RAISE EXCEPTION 'UNDO CHECK FAILED on % (got %, expected %)', v_expected.fn, v_actual, v_expected.expected_md5;
    END IF;
  END LOOP;
END $$;

COMMIT;
