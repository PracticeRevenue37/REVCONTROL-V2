create or replace function public.engine_hygiene(p_run uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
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
end $$;
update specialty_rules set active = false where version = '1';
insert into specialty_rules (specialty, rule_key, definition, severity, active, version) values
 ('dermatology','biopsy_primary_codes', '{"type":"max_per_encounter","codes":["11102","11104","11106"],"max":1,
   "title":"%s encounters with more than one primary biopsy code",
   "detail":"Only one primary biopsy code (11102/11104/11106) per encounter; extra biopsies use the add-on codes (11103/11105/11107)."}', 'medium', true, '2'),
 ('dermatology','premalignant_destruction', '{"type":"not_together","a":["17004"],"b":["17000","17003"],"scope":"patient_dos",
   "title":"%s encounters with 17004 billed together with 17000/17003","detail":"17004 (15+ lesions) is billed alone, not with 17000 or 17003."}', 'medium', true, '2'),
 ('dermatology','units_17003', '{"type":"units_max","codes":["17003"],"max":13,
   "title":"%s lines of 17003 over 13 units","detail":"17003 covers lesions 2-14 (max 13 units)."}', 'medium', true, '2'),
 ('dermatology','benign_destruction', '{"type":"not_together","a":["17110"],"b":["17111"],"scope":"patient_dos",
   "title":"%s encounters with 17110 and 17111 together","detail":"17110 and 17111 are not billed together on the same date."}', 'medium', true, '2'),
 ('dermatology','mohs_pathology', '{"type":"not_together","a":["17311","17312","17313","17314","17315"],"b":["88305"],"scope":"patient_dos_provider",
   "title":"%s encounters with 88305 billed by the Mohs surgeon","detail":"Pathology is included in Mohs surgery (17311-17315) for the same specimen."}', 'high', true, '2'),
 ('dermatology','mohs_same_day_biopsy', '{"type":"together_without_modifier","a":["17311","17313"],"b":["11102","11103","11104","11105","11106","11107"],
   "modifiers":["59","XS","XE","XP","XU"],"scope":"patient_dos",
   "title":"%s same-day biopsies with Mohs without modifier 59/X","detail":"A same-day biopsy with Mohs needs 59 or an X modifier, and only when no prior pathology exists."}', 'medium', true, '2'),
 ('dermatology','excision_simple_repair', '{"type":"not_together",
   "a":["11400","11401","11402","11403","11404","11406","11420","11421","11422","11423","11424","11426","11440","11441","11442","11443","11444","11446",
        "11600","11601","11602","11603","11604","11606","11620","11621","11622","11623","11624","11626","11640","11641","11642","11643","11644","11646"],
   "b":["12001","12002","12004","12005","12006","12007","12011","12013","12014","12015","12016","12017","12018","12020","12021"],"scope":"claim",
   "title":"%s claims with a simple repair billed with an excision","detail":"Simple repair is included in the excision code."}', 'medium', true, '2'),
 ('dermatology','repair_size_review', '{"type":"flag_codes",
   "codes":["12031","12032","12034","12035","12036","12037","12041","12042","12044","12045","12046","12047","12051","12052","12053","12054","12055","12056","12057",
            "13100","13101","13102","13120","13121","13122","13131","13132","13133","13151","13152","13153","13160"],
   "title":"%s intermediate/complex repairs to check for size documentation","detail":"Flag for documentation review (Tier 2): repair length must be documented.","direction":"info"}', 'low', true, '2'),
 ('dermatology','cosmetic_vs_medical', '{"type":"dx_only","codes":["17110","17111","11300","11301","11302","11303","11305","11306","11307","11308",
   "11310","11311","11312","11313"],"only_dx":["L821"],
   "title":"%s benign lesion removals billed to insurance with only a non-inflamed seborrheic keratosis diagnosis",
   "detail":"Without a symptom diagnosis (e.g. inflamed, irritated, bleeding) the removal may be cosmetic and not covered."}', 'medium', true, '2'),
 ('dermatology','pathology_split', '{"type":"requires_modifier","codes":["88305"],"modifiers":["26","TC"],
   "title":"%s in-house pathology lines without 26 or TC","detail":"Enable this rule only if the practice does not perform both components."}', 'low', false, '2')
on conflict (specialty, rule_key, version) do update set definition = excluded.definition, severity = excluded.severity;
create or replace function public.engine_specialty(p_run uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  x record; v_spec text; s record; d jsonb; v_n int; v_out jsonb := '{}'; a text[]; b text[]; m text[]; v_scope text;
begin
  select * into x from _run_ctx(p_run);
  select coalesce(lower(specialty), 'dermatology') into v_spec from organizations where id = x.org;
  if not exists (select 1 from specialty_rules where active and v_spec like specialty || '%') then
    return jsonb_build_object('skipped', 'No rules pack for this specialty yet');
  end if;
  for s in select * from specialty_rules where active and v_spec like specialty || '%' order by rule_key loop
    d := s.definition; v_n := 0;
    a := array(select jsonb_array_elements_text(coalesce(d->'a', d->'codes')));
    b := array(select jsonb_array_elements_text(coalesce(d->'b', '[]')));
    m := array(select jsonb_array_elements_text(coalesce(d->'modifiers', '[]')));
    v_scope := coalesce(d->>'scope', 'patient_dos');
    if d->>'type' = 'max_per_encounter' then
      select count(*) into v_n from (select claim_id from v_audit_lines where org_id = x.org and dos between x.d_start and x.d_end
        and cpt = any(a) group by claim_id having count(*) > (d->>'max')::int) t;
    elsif d->>'type' in ('not_together', 'together_without_modifier') then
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
    end if;
    v_out := v_out || jsonb_build_object(s.rule_key, v_n);
    if v_n > 0 then
      insert into findings (run_id, org_id, engine, category, title, detail, direction, severity, dollar_impact, evidence)
      values (p_run, x.org, 'specialty', s.rule_key, format(coalesce(d->>'title', s.rule_key || ': %s'), v_n), d->>'detail',
        coalesce(d->>'direction', 'compliance')::finding_direction, s.severity, 0,
        jsonb_build_object('rule', format('8.12 %s (%s rules v%s)', s.rule_key, s.specialty, s.version), 'count', v_n));
    end if;
  end loop;
  return v_out || jsonb_build_object('note', 'Rules must be validated by the coding lead before launch.');
end $$;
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
end $$;
create or replace function public.start_audit() returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_org uuid := public.my_org_id(); v_run uuid; v_start date; v_end date; v_missing text[]; v_known numeric;
  v_engines text[] := array['denials','ar','ncci','underpayment','em_distribution','modifiers','icd10',
                            'hygiene','specialty','exclusion','enrollment','workflow'];
begin
  if v_org is null or not public.is_org_owner(v_org) then
    raise exception 'Only the practice owner can run the audit';
  end if;
  if not public.has_signed_baa() then raise exception 'Please sign the BAA first'; end if;
  if exists (select 1 from audit_runs where org_id = v_org and tier = 1 and status in ('queued','running','scoring')) then
    raise exception 'An audit is already running. Please wait for it to finish.';
  end if;
  select array_agg(i->>'label') into v_missing from jsonb_array_elements(public.upload_checklist()) i
   where (i->>'required')::boolean and not (i->>'done')::boolean;
  if v_missing is not null then
    raise exception 'Please upload and process these reports first: %', array_to_string(v_missing, '; ');
  end if;
  select min(dos), max(dos) into v_start, v_end from claims where org_id = v_org;
  select 100.0 * coalesce(sum(cl.charge) filter (where py.payer_type is not null and py.payer_type <> 'other'), 0)
         / nullif(sum(cl.charge), 0) into v_known
  from claim_lines cl join claims c on c.id = cl.claim_id left join payers py on py.id = c.payer_id where cl.org_id = v_org;
  if coalesce(v_known, 0) < 95 then
    raise exception 'Payer type is known for only % percent of claim dollars (need 95 percent). Please set payer types in Settings > Payers.', round(coalesce(v_known, 0), 1);
  end if;
  insert into audit_runs (org_id, tier, status, period_start, period_end, totals)
  values (v_org, 1, 'queued', v_start, v_end,
          jsonb_build_object('data_warning', case when v_end - v_start + 1 < 90
            then 'Less than 90 days of data: results are less reliable.' end))
  returning id into v_run;
  insert into engine_jobs (run_id, org_id, engine) select v_run, v_org, unnest(v_engines);
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), v_org, 'start_audit', 'audit_runs', v_run);
  return v_run;
end $$;
create or replace function public.run_hold_reason(p_run uuid) returns text
language sql stable security definer set search_path = public as $$
  select case when exists (select 1 from exclusion_checks where run_id = p_run and result in ('possible_match','confirmed_match')
                           and review_decision is null)
              then 'Exclusion list match waiting for admin review' end
$$;
create or replace function public.build_report_payload(p_run uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  run record; o record; m jsonb; t jsonb; v_payload jsonb; v_findings jsonb; v_checks jsonb; v_scorecards jsonb;
  v_trend jsonb; v_ar jsonb; v_kpis jsonb; v_max_den numeric; v_den_bench numeric := get_setting('denials.medium_rate_pct', 5);
  v_excl jsonb;
begin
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
    'underpayments', jsonb_build_object('lines', m->'underpayment'->'underpaid_lines',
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
end $$;
create or replace function public.report_appeal_list(p_run uuid, p_kind text)
returns table (claim_number text, dos date, cpt text, modifiers text, payer text, billed numeric, allowed numeric,
               paid numeric, expected numeric, variance numeric, denial_category text, appeal_deadline date)
language plpgsql security definer set search_path = public as $$
declare v_org uuid;
begin
  select org_id into v_org from audit_runs where id = p_run;
  if v_org is null or not public.can_see_phi(v_org) then raise exception 'Not allowed'; end if;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), v_org, 'export_' || p_kind, 'audit_runs', p_run);
  if p_kind = 'underpayments' then
    return query
      select l.claim_number, l.dos, l.cpt, array_to_string(l.modifiers, ','), py.name, l.charge, l.allowed, l.paid,
             (d->>'e')::numeric, round((d->>'e')::numeric - l.allowed, 2), null::text, null::date
      from findings f cross join lateral jsonb_array_elements(f.evidence->'line_detail') d
      join v_audit_lines l on l.line_id = (d->>'id')::uuid left join payers py on py.id = l.payer_id
      where f.run_id = p_run and f.engine = 'underpayment' order by 10 desc;
  elsif p_kind = 'denials' then
    return query
      select l.claim_number, l.dos, l.cpt, array_to_string(l.modifiers, ','), py.name, l.charge, l.allowed, l.paid,
             line_expected_allowed(v_org, l.payer_id, l.cpt, l.units, l.charge), null::numeric, l.denial_category, l.appeal_deadline
      from findings f cross join lateral jsonb_array_elements_text(f.evidence->'line_ids') i
      join v_audit_lines l on l.line_id = i::uuid left join payers py on py.id = l.payer_id
      where f.run_id = p_run and f.engine = 'denials' and f.category = 'recoverable' order by l.dos;
  else
    raise exception 'Unknown list %', p_kind;
  end if;
end $$;
create or replace function public.log_event(p_action text, p_entity text, p_entity_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_org uuid;
begin
  if p_action not in ('view_report','download_report','view_sample_report','view_file_errors') then
    raise exception 'Unknown action';
  end if;
  if p_entity = 'audit_runs' then select org_id into v_org from audit_runs where id = p_entity_id; end if;
  if p_entity = 'files' then select org_id into v_org from files where id = p_entity_id; end if;
  if v_org is not null and not public.is_member(v_org) then raise exception 'Not allowed'; end if;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), v_org, p_action, p_entity, p_entity_id);
end $$;
do $$
declare f text;
begin
  foreach f in array array['engine_denials','engine_ar','engine_ncci','engine_underpayment','engine_em_distribution',
    'engine_modifiers','engine_icd10','engine_hygiene','engine_specialty','engine_exclusion','engine_enrollment',
    'engine_workflow','score_audit','sync_exclusion_findings','build_report_payload','run_hold_reason'] loop
    execute format('revoke all on function public.%I(uuid) from public, anon, authenticated', f);
    execute format('grant execute on function public.%I(uuid) to service_role', f);
  end loop;
end $$;
revoke all on function public.run_engine(uuid, text) from public, anon, authenticated;
grant execute on function public.run_engine(uuid, text) to service_role;
revoke all on function public.fix_for(text, text) from public, anon, authenticated;
revoke all on function public.get_setting_json(text, jsonb) from public, anon, authenticated;
revoke all on function public.start_audit() from public, anon;
revoke all on function public.report_appeal_list(uuid, text) from public, anon;
revoke all on function public.log_event(text, text, uuid) from public, anon;
grant execute on function public.start_audit() to authenticated;
grant execute on function public.report_appeal_list(uuid, text) to authenticated;
grant execute on function public.log_event(text, text, uuid) to authenticated;
grant all on npi_lookups, fix_templates to service_role;