create table if not exists npi_lookups (
  npi text primary key,
  found boolean not null,
  status text,
  name text,
  last_name text,
  first_name text,
  enumeration_type text,
  primary_taxonomy_code text,
  primary_taxonomy_desc text,
  taxonomies jsonb,
  practice_states text[],
  pecos_enrolled boolean,
  error text,
  fetched_at timestamptz default now()
);
alter table npi_lookups enable row level security;
drop policy if exists npi_lookups_read on npi_lookups;
create policy npi_lookups_read on npi_lookups for select to authenticated using (true);
alter table exclusion_checks add column if not exists subject_name text;
alter table exclusion_checks add column if not exists subject_npi text;
alter table exclusion_checks add column if not exists reviewed_at timestamptz;
alter table exclusion_checks add column if not exists review_decision text check (review_decision in ('confirmed','cleared'));
alter table exclusion_checks add column if not exists review_note text;
create index if not exists exclusion_checks_run on exclusion_checks (run_id);
alter table reports add column if not exists hold_reason text;
alter table reports add column if not exists published_by uuid references profiles(id);
insert into engine_settings (key, value, description) values
 ('hygiene.filing_limit_days.medicare',  '365', 'Timely filing limit (days) - confirm per payer'),
 ('hygiene.filing_limit_days.medicaid',  '90',  'Timely filing limit (days) - varies by state, confirm'),
 ('hygiene.filing_limit_days.commercial','90',  'Timely filing limit (days) - confirm per contract'),
 ('hygiene.filing_limit_days.other',     '90',  'Timely filing limit (days) for other payers'),
 ('hygiene.filing_risk_share',           '0.8', 'Flag when DOS to submission is over this share of the limit'),
 ('modifiers.laterality_cpts',           '[]',  'CPT codes that need LT/RT/50 (JSON array) - coding lead to fill'),
 ('workflow.high_score',                 '50',  'Workflow risk score at or above this = high'),
 ('workflow.medium_score',               '25',  'Workflow risk score at or above this = medium'),
 ('exclusion.name_match',                '"exact"', 'Name matching rule: exact normalized last + first name'),
 ('tier2.sample_size_default',           '10',  'Encounters per provider (5-30)'),
 ('tier2.second_review_usd',             '500', 'Overcode findings above this need a second review'),
 ('tier2.band_pass_pct',                 '95',  'Accuracy at or above this = Pass'),
 ('tier2.band_improve_pct',              '85',  'Accuracy at or above this = Needs improvement'),
 ('tier2.min_confidence',                '0.7', 'AI confidence below this = needs human attention'),
 ('retention.prospect_days',             '90',  'Delete raw uploads + chart notes this many days after report for non-clients'),
 ('cost.token_price_input_per_mtok',     '3',   'USD per million input tokens (update to your contract)'),
 ('cost.token_price_output_per_mtok',    '15',  'USD per million output tokens (update to your contract)'),
 ('cost.coder_cost_per_minute',          '0.75','Coder cost per minute (USD)')
on conflict (key) do nothing;
create or replace function public.get_setting_json(p_key text, p_default jsonb)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select value from engine_settings where key = p_key), p_default)
$$;
insert into ref_em_benchmarks (year, specialty, cpt, share_pct, version)
select 2026, 'dermatology', c, s, 'SAMPLE-TEST' from (values ('99202', 22), ('99203', 52), ('99204', 22), ('99205', 4)) v(c, s)
where not exists (select 1 from ref_em_benchmarks where cpt = v.c and specialty = 'dermatology');
create table if not exists fix_templates (
  engine text not null,
  category text not null default '*',
  text text not null,
  updated_at timestamptz default now(),
  primary key (engine, category)
);
alter table fix_templates enable row level security;
drop policy if exists fix_templates_read on fix_templates;
create policy fix_templates_read on fix_templates for select to authenticated using (true);
insert into fix_templates (engine, category, text) values
 ('denials','eligibility','Run real-time eligibility checks before every visit.'),
 ('denials','prior_auth','Track prior authorizations in a log with expiry dates.'),
 ('denials','missing_info','Add claim scrubber rules for required fields before submission.'),
 ('denials','medical_necessity','Check diagnosis-to-procedure coverage (LCD) before billing.'),
 ('denials','duplicate','Block resubmission of already-billed lines in the PM system.'),
 ('denials','timely_filing','Submit claims within 5 days of the visit; monitor filing deadlines.'),
 ('denials','credentialing','Finish payer enrollment before new providers see patients.'),
 ('denials','*','Work denials within 7 days and appeal the recoverable ones.'),
 ('underpayment','*','Send the underpaid-line list to the payer for reprocessing.'),
 ('ar','*','Set weekly A/R follow-up on balances over 60 days.'),
 ('ncci','ptp_missing_modifier','Add modifier 25 only when a separate E/M is documented; scrub pairs before billing.'),
 ('ncci','*','Correct unit counts and code pairs before submission.'),
 ('modifiers','*','Audit a sample of modifier 25 visits for separate documentation.'),
 ('modifiers','laterality','Add LT, RT or 50 on codes that need a side.'),
 ('em_distribution','*','Request a documentation audit (Tier 2) to confirm E/M levels.'),
 ('icd10','*','Code to the highest specificity and link a diagnosis to every line.'),
 ('icd10','lcd','Check the LCD covered diagnosis list before billing Medicare.'),
 ('hygiene','*','Fix charge-entry workflow and add duplicate checks.'),
 ('hygiene','credit_balance','Review credit balances and refund overpayments promptly.'),
 ('specialty','*','Coder education on dermatology procedure coding rules.'),
 ('exclusion','*','Remove excluded individuals from billing and talk to healthcare counsel.'),
 ('enrollment','*','Fix NPI / enrollment records with NPPES, PECOS and each payer.'),
 ('workflow','*','Tighten front-desk eligibility and prior-auth steps (see questionnaire answers).'),
 ('chart_review','*','Provider education on documentation for the codes billed.'),
 ('*','*','Review with your billing team.')
on conflict (engine, category) do nothing;
create or replace function public.fix_for(p_engine text, p_category text) returns text
language sql stable security definer set search_path = public as $$
  select text from fix_templates
  where (engine = p_engine and category = p_category) or (engine = p_engine and category = '*') or (engine = '*')
  order by (engine = p_engine) desc, (category = p_category) desc limit 1
$$;
create or replace function public.norm_name(p text) returns text
language sql immutable as $$ select regexp_replace(lower(coalesce(p, '')), '[^a-z]', '', 'g') $$;
create or replace function public.split_person_name(p text, out first_name text, out last_name text)
language plpgsql immutable as $$
declare parts text[];
begin
  parts := array(select w from unnest(regexp_split_to_array(
             regexp_replace(lower(coalesce(p, '')), ',.*$', ''), '\s+')) w
           where w <> '' and regexp_replace(w, '[^a-z]', '', 'g') not in
             ('dr','mr','mrs','ms','md','do','np','pa','pac','rn','dnp','phd','jr','sr','ii','iii','faad'));
  if cardinality(parts) = 0 then return; end if;
  first_name := norm_name(parts[1]);
  last_name := norm_name(parts[cardinality(parts)]);
end $$;
create or replace function public.engine_exclusion(p_run uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare x record; s record; v_hit record; v_ver text; v_n int := 0; v_clear int := 0; v_pos int := 0; v_conf int := 0;
begin
  select * into x from _run_ctx(p_run);
  select max(version) into v_ver from ref_leie;
  if v_ver is null then
    return jsonb_build_object('skipped', 'OIG LEIE list not loaded yet (Admin > Reference data > Refresh LEIE).');
  end if;
  delete from exclusion_checks where run_id = p_run and source = 'LEIE';
  for s in
    select 'provider' as t, p.id, p.full_name as name, nullif(trim(p.npi), '') as npi,
           (split_person_name(p.full_name)).first_name as fn, (split_person_name(p.full_name)).last_name as ln
    from providers p where p.org_id = x.org and coalesce(p.active, true)
    union all
    select 'staff', r.id, r.first_name || ' ' || r.last_name, nullif(trim(r.npi), ''),
           norm_name(r.first_name), norm_name(r.last_name)
    from staff_roster r where r.org_id = x.org
  loop
    v_n := v_n + 1;
    select l.*, (s.npi is not null and l.npi = s.npi) as npi_match into v_hit
    from ref_leie l
    where (norm_name(l.last_name) = s.ln and norm_name(l.first_name) = s.fn
           or (s.npi is not null and l.npi = s.npi and l.npi !~ '^0+$'))
      and (l.reinstate_date is null or l.reinstate_date > current_date)
    order by (s.npi is not null and l.npi = s.npi) desc limit 1;
    insert into exclusion_checks (run_id, org_id, subject_type, subject_id, subject_name, subject_npi, source, result,
                                  matched_record, data_version)
    values (p_run, x.org, s.t, s.id, s.name, s.npi, 'LEIE',
      case when v_hit is null then 'clear'
           when v_hit.npi_match and norm_name(v_hit.last_name) = s.ln then 'confirmed_match'
           else 'possible_match' end,
      case when v_hit is null then null else jsonb_build_object('last_name', v_hit.last_name, 'first_name', v_hit.first_name,
        'mid_name', v_hit.mid_name, 'npi', v_hit.npi, 'excl_type', v_hit.excl_type, 'excl_date', v_hit.excl_date,
        'state', v_hit.state, 'dob', v_hit.dob) end,
      v_ver);
  end loop;
  select count(*) filter (where result = 'clear'), count(*) filter (where result = 'possible_match'),
         count(*) filter (where result = 'confirmed_match')
    into v_clear, v_pos, v_conf from exclusion_checks where run_id = p_run;
  perform public.sync_exclusion_findings(p_run);
  return jsonb_build_object('screened', v_n, 'clear', v_clear, 'possible_match', v_pos, 'confirmed_match', v_conf,
    'leie_version', v_ver, 'sam', coalesce((select jsonb_build_object('checked', count(*)) from exclusion_checks
                                            where run_id = p_run and source = 'SAM'), '{}'));
end $$;
create or replace function public.sync_exclusion_findings(p_run uuid) returns void
language plpgsql security definer set search_path = public as $$
declare x record; c record;
begin
  select * into x from _run_ctx(p_run);
  delete from findings where run_id = p_run and engine = 'exclusion';
  for c in select * from exclusion_checks where run_id = p_run and result <> 'clear' loop
    if c.review_decision = 'confirmed' then
      insert into findings (run_id, org_id, engine, category, title, detail, provider_id, direction, severity, dollar_impact,
                            evidence, priority_score)
      values (p_run, x.org, 'exclusion', 'confirmed_match', format('Excluded individual on staff: %s', c.subject_name),
        format('Confirmed on the %s exclusion list (verified by our team). Federal health programs cannot pay for services by excluded people. Talk to healthcare counsel now.', c.source),
        case when c.subject_type = 'provider' then c.subject_id end, 'compliance', 'critical', 0,
        jsonb_build_object('rule', '8.7 confirmed exclusion match', 'source', c.source, 'data_version', c.data_version,
                           'check_id', c.id), 100);
    elsif c.review_decision is null then
      insert into findings (run_id, org_id, engine, category, title, detail, provider_id, direction, severity, dollar_impact, evidence)
      values (p_run, x.org, 'exclusion', 'pending_review', format('Exclusion list match under review: %s', c.subject_name),
        'A name on the exclusion list matches. Our team verifies every match before it is reported.',
        case when c.subject_type = 'provider' then c.subject_id end, 'compliance', 'high', 0,
        jsonb_build_object('rule', '8.7 possible match (not confirmed)', 'source', c.source, 'check_id', c.id));
    end if;
  end loop;
end $$;
create or replace function public.engine_enrollment(p_run uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  x record; p record; n record; v_out jsonb := '[]'; v_issues text[]; v_states text[]; v_checked int := 0;
  v_cred_usd numeric := 0; r record; v_q6 text; v_medicare boolean;
begin
  select * into x from _run_ctx(p_run);
  select array_agg(distinct upper(state)) into v_states from locations where org_id = x.org and state is not null;
  for p in select * from providers where org_id = x.org and coalesce(active, true) order by full_name loop
    v_issues := '{}';
    select * into n from npi_lookups where npi = nullif(trim(p.npi), '');
    select exists (select 1 from v_audit_lines l where l.provider_id = p.id and l.payer_type in ('medicare','medicare_advantage')
                   and l.dos between x.d_start and x.d_end) into v_medicare;
    if coalesce(trim(p.npi), '') = '' then
      v_issues := array_append(v_issues, 'No NPI on file');
      insert into findings (run_id, org_id, engine, category, title, detail, provider_id, direction, severity, dollar_impact, evidence)
      values (p_run, x.org, 'enrollment', 'missing_npi', format('%s has no NPI on file', p.full_name),
        'Every rendering provider needs a valid individual NPI.', p.id, 'compliance', 'high', 0,
        jsonb_build_object('rule', '8.8 NPI present'));
    elsif n is null then
      v_issues := array_append(v_issues, 'NPPES not checked');
    else
      v_checked := v_checked + 1;
      if not n.found then
        v_issues := array_append(v_issues, 'NPI not found in NPPES');
        insert into findings (run_id, org_id, engine, category, title, detail, provider_id, direction, severity, dollar_impact, evidence)
        values (p_run, x.org, 'enrollment', 'npi_not_found', format('NPI %s for %s is not in the NPPES registry', p.npi, p.full_name),
          'Claims with an invalid rendering NPI are denied.', p.id, 'compliance', 'high', 0,
          jsonb_build_object('rule', '8.8 NPPES lookup', 'npi', p.npi));
      else
        if coalesce(n.status, 'A') <> 'A' then
          v_issues := array_append(v_issues, 'NPI is not active');
          insert into findings (run_id, org_id, engine, category, title, detail, provider_id, direction, severity, dollar_impact, evidence)
          values (p_run, x.org, 'enrollment', 'npi_inactive', format('NPI for %s is not active in NPPES', p.full_name),
            'An inactive NPI causes denials. Update the NPPES record.', p.id, 'compliance', 'high', 0,
            jsonb_build_object('rule', '8.8 NPPES status', 'status', n.status));
        end if;
        if n.last_name is not null and norm_name(n.last_name) <> (split_person_name(p.full_name)).last_name then
          v_issues := array_append(v_issues, 'Name differs from NPPES');
          insert into findings (run_id, org_id, engine, category, title, detail, provider_id, direction, severity, dollar_impact, evidence)
          values (p_run, x.org, 'enrollment', 'name_mismatch', format('%s: name does not match the NPPES record', p.full_name),
            format('NPPES lists this NPI as %s. Check the NPI entered in your system.', n.name), p.id, 'compliance', 'medium', 0,
            jsonb_build_object('rule', '8.8 NPPES name', 'nppes_name', n.name));
        end if;
        if coalesce(p.specialty, '') <> '' and n.primary_taxonomy_desc is not null
           and position(lower(split_part(p.specialty, ' ', 1)) in lower(n.primary_taxonomy_desc)) = 0 then
          v_issues := array_append(v_issues, 'Taxonomy differs from specialty');
          insert into findings (run_id, org_id, engine, category, title, detail, provider_id, direction, severity, dollar_impact, evidence)
          values (p_run, x.org, 'enrollment', 'taxonomy_mismatch', format('%s: NPPES taxonomy is "%s"', p.full_name, n.primary_taxonomy_desc),
            format('Specialty on file is %s. A taxonomy that does not match can cause payer edits.', p.specialty), p.id, 'info', 'low', 0,
            jsonb_build_object('rule', '8.8 taxonomy vs specialty', 'taxonomy', n.primary_taxonomy_code));
        end if;
        if v_states is not null and n.practice_states is not null and not (n.practice_states && v_states) then
          v_issues := array_append(v_issues, 'Practice location not listed in NPPES');
          insert into findings (run_id, org_id, engine, category, title, detail, provider_id, direction, severity, dollar_impact, evidence)
          values (p_run, x.org, 'enrollment', 'location_mismatch', format('%s is not listed at a practice location in your state', p.full_name),
            format('NPPES practice location state(s): %s. Your locations: %s.', array_to_string(n.practice_states, ', '), array_to_string(v_states, ', ')),
            p.id, 'compliance', 'medium', 0, jsonb_build_object('rule', '8.8 NPPES practice location'));
        end if;
        if v_medicare and n.pecos_enrolled is false then
          v_issues := array_append(v_issues, 'Not found in Medicare PECOS data');
          insert into findings (run_id, org_id, engine, category, title, detail, provider_id, direction, severity, dollar_impact, evidence)
          values (p_run, x.org, 'enrollment', 'pecos', format('%s bills Medicare but is not in the PECOS enrollment data', p.full_name),
            'Confirm Medicare enrollment before billing Medicare for this provider.', p.id, 'compliance', 'high', 0,
            jsonb_build_object('rule', '8.8 PECOS enrollment'));
        end if;
      end if;
    end if;
    v_out := v_out || jsonb_build_object('provider_id', p.id, 'provider', p.full_name, 'npi', p.npi,
      'nppes', case when n is null then 'not_checked' when not n.found then 'not_found' else coalesce(n.status, 'A') end,
      'taxonomy', n.primary_taxonomy_desc, 'pecos', n.pecos_enrolled, 'issues', to_jsonb(v_issues));
  end loop;
  for r in select pr.id, pr.full_name, count(*) n, sum(line_expected_allowed(x.org, l.payer_id, l.cpt, l.units, l.charge)) usd
           from v_audit_lines l join providers pr on pr.id = l.provider_id
           where l.org_id = x.org and l.dos between x.d_start and x.d_end and l.denial_category = 'credentialing'
           group by pr.id, pr.full_name loop
    v_cred_usd := v_cred_usd + coalesce(r.usd, 0);
    insert into findings (run_id, org_id, engine, category, title, detail, provider_id, direction, severity, dollar_impact, evidence)
    values (p_run, x.org, 'enrollment', 'credentialing_denials', format('%s: %s lines denied for provider enrollment reasons', r.full_name, r.n),
      'Denials with provider-related reason codes (B7, 170, 185). Check payer enrollment for this provider.', r.id,
      'lost_revenue', 'medium', round(coalesce(r.usd, 0) * x.ann, 2),
      jsonb_build_object('rule', '8.8 provider-related CARC denials (annualized)', 'lines', r.n));
  end loop;
  select answers->>'q6_new_provider' into v_q6 from questionnaire_responses where org_id = x.org;
  if v_q6 in ('sometimes', 'often') then
    insert into findings (run_id, org_id, engine, category, title, detail, direction, severity, dollar_impact, evidence)
    values (p_run, x.org, 'enrollment', 'pre_enrollment_visits', 'New providers see patients before enrollment is complete',
      'Questionnaire answer. Visits before enrollment are often denied and cannot be rebilled.', 'compliance',
      (case when v_q6 = 'often' then 'high' else 'medium' end)::severity, 0,
      jsonb_build_object('rule', '8.8 questionnaire q6', 'answer', v_q6));
  end if;
  return jsonb_build_object('providers', v_out, 'nppes_checked', v_checked,
    'credentialing_denials_usd', round(v_cred_usd * x.ann, 2),
    'note', case when v_checked = 0 then 'NPPES registry could not be reached; NPI checks will run on the next audit.' end);
end $$;
create or replace function public.engine_workflow(p_run uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  x record; v_has boolean; v_score int; v_src text; v_top jsonb; v_share numeric; v_usd numeric; v_total numeric;
  v_hi numeric := get_setting('workflow.high_score', 50); v_med numeric := get_setting('workflow.medium_score', 25);
begin
  select * into x from _run_ctx(p_run);
  select coalesce(sum(line_expected_allowed(x.org, payer_id, cpt, units, charge)) filter
           (where denial_category in ('eligibility','prior_auth')), 0),
         coalesce(sum(charge) filter (where denied), 0),
         round(100.0 * coalesce(sum(charge) filter (where denial_category in ('eligibility','prior_auth')), 0)
               / nullif(sum(charge) filter (where denied), 0), 1)
    into v_usd, v_total, v_share
  from v_audit_lines where org_id = x.org and dos between x.d_start and x.d_end;
  v_has := exists (select 1 from questionnaire_responses where org_id = x.org);
  if v_has then
    v_score := public.workflow_score(x.org); v_src := 'questionnaire';
    select coalesce(jsonb_agg(t order by t.points desc), '[]') into v_top from (
      select q.question, o->>'label' as answer, (o->>'points')::int as points
      from questionnaire_responses r cross join questionnaire_questions q cross join lateral jsonb_array_elements(q.options) o
      where r.org_id = x.org and o->>'value' = r.answers->>q.id and (o->>'points')::int > 0
      order by (o->>'points')::int desc limit 3) t;
  else
    v_score := least(100, round(coalesce(v_share, 0) * 2))::int; v_src := 'inferred'; v_top := '[]';
  end if;
  if v_score >= v_med then
    insert into findings (run_id, org_id, engine, category, title, detail, direction, severity, dollar_impact, evidence)
    values (p_run, x.org, 'workflow', 'risk_score', format('Front-end workflow risk score is %s out of 100', v_score),
      format('%s Eligibility and prior-auth denials: %s%% of denied dollars.',
             case when v_src = 'inferred' then 'Estimated from denial codes (questionnaire not answered).'
                  else 'Based on your questionnaire answers.' end, coalesce(v_share, 0)),
      'info', (case when v_score >= v_hi then 'high' else 'medium' end)::severity, 0,
      jsonb_build_object('rule', '8.9 questionnaire points + eligibility/auth denial share', 'score', v_score, 'source', v_src,
                         'top_answers', v_top));
  end if;
  return jsonb_build_object('score', v_score, 'source', v_src,
    'band', case when v_score >= v_hi then 'high' when v_score >= v_med then 'medium' else 'low' end,
    'top_answers', v_top, 'elig_auth_denied_usd', round(v_usd * x.ann, 2), 'elig_auth_share_pct', v_share);
end $$;
create or replace function public.engine_underpayment(p_run uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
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
end $$;
create or replace function public.engine_em_distribution(p_run uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  x record; r record; v_out jsonb := '[]'; v_bench numeric; v_bench_all jsonb; v_share numeric; v_diff numeric; v_need int;
  v_fee numeric; v_pts numeric := get_setting('em.diff_points', 15); v_min numeric := get_setting('em.min_lines', 50);
  v_codes text[]; v_top2 text[]; v_label text;
begin
  select * into x from _run_ctx(p_run);
  create temp table if not exists _em (provider_id uuid, cpt text, n int) on commit drop;
  truncate _em;
  insert into _em select provider_id, cpt, count(*) from v_audit_lines
   where org_id = x.org and dos between x.d_start and x.d_end and provider_id is not null
     and cpt in ('99202','99203','99204','99205','99212','99213','99214','99215') group by 1, 2;
  insert into _em select provider_id, cpt, sum(line_count)::int from cpt_frequency f
   where f.org_id = x.org and provider_id is not null and cpt in ('99202','99203','99204','99205','99212','99213','99214','99215')
     and not exists (select 1 from _em e where e.provider_id = f.provider_id) group by 1, 2;
  foreach v_label in array array['established', 'new'] loop
    v_codes := case when v_label = 'established' then array['99212','99213','99214','99215'] else array['99202','99203','99204','99205'] end;
    v_top2 := v_codes[3:4];
    v_fee := coalesce(
      (select avg(fs.rate) from fee_schedules fs where fs.org_id = x.org and fs.cpt = v_codes[3])
        - (select avg(fs.rate) from fee_schedules fs where fs.org_id = x.org and fs.cpt = v_codes[2]),
      (select nonfacility_rate from ref_mpfs where cpt = v_codes[3] order by year desc limit 1)
        - (select nonfacility_rate from ref_mpfs where cpt = v_codes[2] order by year desc limit 1), 0);
    for r in
      select pr.id, pr.full_name, coalesce(lower(pr.specialty), lower(o.specialty), 'dermatology') as spec,
             sum(e.n) as n, jsonb_object_agg(e.cpt, e.n) as counts
      from _em e join providers pr on pr.id = e.provider_id join organizations o on o.id = pr.org_id
      where e.cpt = any(v_codes) group by pr.id, pr.full_name, 3
    loop
      select sum(share_pct) filter (where cpt = any(v_top2)), jsonb_object_agg(cpt, share_pct)
        into v_bench, v_bench_all from ref_em_benchmarks
       where specialty = r.spec and cpt = any(v_codes)
         and year = (select max(year) from ref_em_benchmarks where specialty = r.spec);
      v_share := round(100.0 * (coalesce((r.counts->>v_top2[1])::int, 0) + coalesce((r.counts->>v_top2[2])::int, 0)) / r.n, 2);
      v_out := v_out || jsonb_build_object('provider_id', r.id, 'provider', r.full_name, 'patient_type', v_label, 'lines', r.n,
        'share_pct', (select jsonb_object_agg(c, round(100.0 * coalesce((r.counts->>c)::int, 0) / r.n, 2)) from unnest(v_codes) c),
        'benchmark_pct', v_bench_all, 'share_top2_pct', v_share, 'benchmark_top2_pct', v_bench,
        'status', case when r.n < v_min then 'insufficient_data' when v_bench is null then 'no_benchmark' else 'assessed' end);
      continue when r.n < v_min or v_bench is null;
      v_diff := v_share - v_bench;
      if v_diff > v_pts then
        insert into findings (run_id, org_id, engine, category, title, detail, provider_id, direction, severity, dollar_impact, evidence)
        values (p_run, x.org, 'em_distribution', 'em_high',
          format('%s bills high %s-patient E/M levels more than peers (screening)', r.full_name, v_label),
          format('%s%% of %s-patient visits are %s/%s vs a %s%% benchmark. This is a screening flag, not a coding error; a chart review is needed.',
                 v_share, v_label, v_top2[1], v_top2[2], v_bench),
          r.id, 'overcode', 'medium', 0,
          jsonb_build_object('rule', format('8.5 top-2 share > benchmark + %s points', v_pts), 'lines', r.n, 'share', v_share,
                             'benchmark', v_bench, 'patient_type', v_label));
      elsif v_diff < -v_pts then
        v_need := ceil((v_bench - v_share) / 100.0 * r.n);
        insert into findings (run_id, org_id, engine, category, title, detail, provider_id, direction, severity, dollar_impact, evidence)
        values (p_run, x.org, 'em_distribution', 'em_low',
          format('%s may be undercoding %s-patient E/M visits (screening)', r.full_name, v_label),
          format('%s%% of %s-patient visits are %s/%s vs a %s%% benchmark. About %s visits would need to move up one level to reach it. Screening estimate, not a coding error.',
                 v_share, v_label, v_top2[1], v_top2[2], v_bench, v_need),
          r.id, 'undercode', 'medium', round(v_need * v_fee * x.ann, 2),
          jsonb_build_object('rule', '8.5 visits to move up one level x fee difference (annualized)', 'visits_to_move', v_need,
                             'fee_difference', v_fee, 'share', v_share, 'benchmark', v_bench, 'patient_type', v_label));
      end if;
    end loop;
  end loop;
  return jsonb_build_object('providers', v_out, 'note', 'Screening flags only, not coding errors. Benchmarks marked SAMPLE-TEST are placeholders.');
end $$;
create or replace function public.engine_modifiers(p_run uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  x record; r record; v_out jsonb := '[]'; v_59 jsonb := '[]'; v_practice numeric;
  v_high numeric := get_setting('modifiers.mod25_high_pct', 80); v_glob int; v_lat int := 0;
  v_lat_cpts text[] := array(select jsonb_array_elements_text(get_setting_json('modifiers.laterality_cpts', '[]')));
  v_x text[] := array['59','XE','XP','XS','XU'];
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
    v_out := v_out || jsonb_build_object('provider_id', r.id, 'provider', r.full_name, 'em_with_minor_procedure', r.n,
                                         'with_25', r.n25, 'mod25_rate_pct', round(100.0 * r.n25 / r.n, 2));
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
  for r in
    select pr.id, pr.full_name, count(*) n, count(*) filter (where a.modifiers && v_x or b.modifiers && v_x) nx
    from v_audit_lines a
    join v_audit_lines b on b.org_id = a.org_id and b.patient_hash = a.patient_hash and b.provider_id = a.provider_id
                        and b.dos = a.dos and b.line_id <> a.line_id
    join ref_ncci_ptp e on e.col1 = a.cpt and e.col2 = b.cpt and e.modifier_indicator = 1
                       and e.effective <= a.dos and (e.deletion is null or e.deletion > a.dos)
    join providers pr on pr.id = a.provider_id
    where a.org_id = x.org and a.dos between x.d_start and x.d_end and b.cpt not like '992%'
    group by pr.id, pr.full_name
  loop
    v_59 := v_59 || jsonb_build_object('provider_id', r.id, 'provider', r.full_name, 'ptp_pairs', r.n, 'with_59_x', r.nx,
                                       'rate_pct', round(100.0 * r.nx / r.n, 2));
  end loop;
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
  if cardinality(v_lat_cpts) > 0 then
    select count(*) into v_lat from v_audit_lines
     where org_id = x.org and dos between x.d_start and x.d_end and cpt = any(v_lat_cpts)
       and not (modifiers && array['LT','RT','50','E1','E2','E3','E4','FA','F1','F2','F3','F4','F5','F6','F7','F8','F9',
                                    'TA','T1','T2','T3','T4','T5','T6','T7','T8','T9']);
    if v_lat > 0 then
      insert into findings (run_id, org_id, engine, category, title, detail, direction, severity, dollar_impact, evidence)
      values (p_run, x.org, 'modifiers', 'laterality', format('%s lines missing a side (LT/RT) modifier', v_lat),
        'These codes need an anatomic or laterality modifier.', 'compliance', 'medium', 0,
        jsonb_build_object('rule', '8.6 laterality modifier required', 'lines', v_lat));
    end if;
  end if;
  return jsonb_build_object('mod25_by_provider', v_out, 'mod25_practice_pct', v_practice,
    'mod25_review_threshold_pct', v_high, 'mod59_by_provider', v_59, 'global_period_lines', v_glob,
    'laterality', case when cardinality(v_lat_cpts) = 0 then 'skipped: laterality code list not set (Admin > Engine settings)'
                       else v_lat::text end);
end $$;
create or replace function public.engine_icd10(p_run uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  x record; r record; v_missing int; v_out jsonb := '[]'; v_pct numeric; v_lim numeric := get_setting('hygiene.unspecified_pct', 20);
  v_ref int; v_invalid int := 0; v_lcd int := 0; v_lcd_usd numeric := 0; v_has_lcd boolean;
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
    v_out := v_out || jsonb_build_object('provider_id', r.id, 'provider', r.full_name, 'lines', r.n, 'unspecified_pct', v_pct);
    if v_pct > v_lim then
      insert into findings (run_id, org_id, engine, category, title, detail, provider_id, direction, severity, dollar_impact, evidence)
      values (p_run, x.org, 'icd10', 'unspecified_dx', format('%s uses unspecified diagnosis codes on %s%% of lines', r.full_name, v_pct),
        format('Over %s%% is a flag. Unspecified codes can trigger medical-necessity denials.', v_lim), r.id, 'compliance', 'medium', 0,
        jsonb_build_object('rule', '8.10 share of lines with is_unspecified dx', 'lines', r.n, 'unspecified', r.nu));
    end if;
  end loop;
  select count(*) into v_ref from ref_icd10;
  if v_ref >= 10000 then
    select count(*) into v_invalid from v_audit_lines l cross join lateral unnest(l.icd10) dx
     where l.org_id = x.org and l.dos between x.d_start and x.d_end
       and not exists (select 1 from ref_icd10 i where i.code = dx and coalesce(i.billable, true)
                       and (i.effective is null or i.effective <= l.dos) and (i.deletion is null or i.deletion > l.dos));
    if v_invalid > 0 then
      insert into findings (run_id, org_id, engine, category, title, detail, direction, severity, dollar_impact, evidence)
      values (p_run, x.org, 'icd10', 'invalid_dx', format('%s diagnosis codes not valid on the date of service', v_invalid),
        'Deleted, header-only (not billable) or not-yet-effective ICD-10 codes are denied.', 'compliance', 'high', 0,
        jsonb_build_object('rule', '8.10 ICD-10 valid and billable on DOS', 'codes', v_invalid,
                           'reference_version', (select max(version) from ref_icd10)));
    end if;
  end if;
  v_has_lcd := exists (select 1 from ref_lcd_codes);
  if v_has_lcd then
    select count(*), coalesce(sum(case when l.denied then l.charge else line_expected_allowed(x.org, l.payer_id, l.cpt, l.units, l.charge) end), 0)
      into v_lcd, v_lcd_usd
    from v_audit_lines l
    where l.org_id = x.org and l.dos between x.d_start and x.d_end and l.payer_type = 'medicare'
      and exists (select 1 from ref_lcd_codes c where c.cpt = l.cpt and c.covered)
      and not exists (select 1 from ref_lcd_codes c where c.cpt = l.cpt and c.covered and replace(c.icd10, '.', '') = any(l.icd10));
    if v_lcd > 0 then
      insert into findings (run_id, org_id, engine, category, title, detail, direction, severity, dollar_impact, evidence)
      values (p_run, x.org, 'icd10', 'lcd', format('%s Medicare lines without a covered diagnosis for the LCD', v_lcd),
        format('Medical necessity risk: none of the billed diagnoses are on the LCD covered list. At-risk dollars: $%s.', round(v_lcd_usd, 2)),
        'compliance', 'medium', 0,
        jsonb_build_object('rule', '8.10 LCD covered diagnosis list', 'lines', v_lcd, 'at_risk_usd', round(v_lcd_usd, 2)));
    end if;
  end if;
  return jsonb_build_object('missing_dx_lines', v_missing, 'unspecified_by_provider', v_out,
    'validity_check', case when v_ref < 10000 then 'skipped: full ICD-10 file not loaded' else 'done' end,
    'invalid_codes', v_invalid,
    'lcd_check', case when v_has_lcd then 'done' else 'skipped: LCD reference not loaded' end, 'lcd_lines', v_lcd);
end $$;