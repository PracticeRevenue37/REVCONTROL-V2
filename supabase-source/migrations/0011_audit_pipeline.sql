-- =====================================================================
-- Migration 0011: queued audit runs + complete Tier 1 engines + report
-- payload                    (PRD 5 pipeline, 8.1-8.12, 10.4, 10.5, 11, 15)
--
--  * start_audit() now only validates and QUEUES the run. The run-audit
--    Edge Function runs each engine in its own call (visible progress,
--    retries), scores, builds the report and publishes it.
--  * Fills the engine gaps: exclusion (LEIE + SAM), enrollment (NPPES),
--    workflow score, 59/X rate, laterality, ICD-10 validity, LCD, timely
--    filing risk, credit balances, POS mismatch, multiple procedure
--    reduction, new-patient E/M, data-driven dermatology rules.
--  * build_report_payload(): one JSON for web + PDF (no patient data, so
--    sales may read it).
-- Safe to re-run.
-- =====================================================================

-- ---------- reference: NPPES lookups cache (public registry data) ---------
create table if not exists npi_lookups (
  npi text primary key,
  found boolean not null,
  status text,                 -- 'A' active
  name text,
  last_name text,
  first_name text,
  enumeration_type text,
  primary_taxonomy_code text,
  primary_taxonomy_desc text,
  taxonomies jsonb,
  practice_states text[],
  pecos_enrolled boolean,      -- null = not checked
  error text,
  fetched_at timestamptz default now()
);
alter table npi_lookups enable row level security;
drop policy if exists npi_lookups_read on npi_lookups;
create policy npi_lookups_read on npi_lookups for select to authenticated using (true);

-- exclusion review trail (PRD 8.7, 12.3 /admin/exclusions)
alter table exclusion_checks add column if not exists subject_name text;
alter table exclusion_checks add column if not exists subject_npi text;
alter table exclusion_checks add column if not exists reviewed_at timestamptz;
alter table exclusion_checks add column if not exists review_decision text check (review_decision in ('confirmed','cleared'));
alter table exclusion_checks add column if not exists review_note text;
create index if not exists exclusion_checks_run on exclusion_checks (run_id);

-- report hold (PRD 11.5: possible/confirmed exclusion pauses publication)
alter table reports add column if not exists hold_reason text;
alter table reports add column if not exists published_by uuid references profiles(id);

-- ---------- more settings ----------------------------------------------------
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

-- sample new-patient E/M benchmark rows (placeholders, NOT CMS data)
insert into ref_em_benchmarks (year, specialty, cpt, share_pct, version)
select 2026, 'dermatology', c, s, 'SAMPLE-TEST' from (values ('99202', 22), ('99203', 52), ('99204', 22), ('99205', 4)) v(c, s)
where not exists (select 1 from ref_em_benchmarks where cpt = v.c and specialty = 'dermatology');

-- ---------- fix templates (PRD 10.5 "maintained library") -------------------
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

-- ---------- helpers ------------------------------------------------------------
create or replace function public.norm_name(p text) returns text
language sql immutable as $$ select regexp_replace(lower(coalesce(p, '')), '[^a-z]', '', 'g') $$;

-- split "Dr. Jane A. Smith, MD" -> (jane, smith)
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

-- =====================================================================
-- 8.7 EXCLUSION SCREENING (LEIE here; SAM rows are added by run-audit)
-- =====================================================================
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

-- rebuild exclusion findings from the check rows (also used after admin review)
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

-- =====================================================================
-- 8.8 ENROLLMENT AND CREDENTIALING (NPPES data loaded by run-audit)
-- =====================================================================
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

  -- provider-related denials (B7, 170, 185 ...)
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

-- =====================================================================
-- 8.9 FRONT-END WORKFLOW
-- =====================================================================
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

-- =====================================================================
-- 8.4 UNDERPAYMENTS (+ multiple procedure reduction, line list for appeals)
-- =====================================================================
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

  -- multiple procedure reduction: modifier 51, or 2nd+ procedure with MPI 2 on the claim, at 50%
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

-- =====================================================================
-- 8.5 E/M DISTRIBUTION (established + new patients; CPT frequency fallback)
-- =====================================================================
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
  -- providers with no claim lines: use the CPT frequency report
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

-- =====================================================================
-- 8.6 MODIFIERS (25 rate, 59/X rate, global period, laterality)
-- =====================================================================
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

  -- 59 / X{EPSU} rate on lines that bypass a PTP edit (indicator 1), per provider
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

  -- global period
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

  -- laterality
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

-- =====================================================================
-- 8.10 ICD-10 (missing, unspecified, validity on DOS, LCD coverage)
-- =====================================================================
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

  -- validity on the date of service (only with the full CMS file loaded)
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

  -- LCD medical necessity (Medicare lines)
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

-- =====================================================================
-- 8.11 BILLING HYGIENE (all six checks)
-- =====================================================================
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

  -- timely filing risk: DOS -> first submission over 80% of the payer filing limit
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

  -- credit balances (negative A/R)
  select coalesce(sum(balance), 0) into v_credit from ar_snapshots
   where org_id = x.org and balance < 0 and as_of = (select max(as_of) from ar_snapshots where org_id = x.org);
  if v_credit < 0 then
    insert into findings (run_id, org_id, engine, category, title, detail, direction, severity, dollar_impact, evidence)
    values (p_run, x.org, 'hygiene', 'credit_balance', format('Credit balances of $%s in A/R', abs(v_credit)),
      'Negative balances can be overpayments that must be refunded. Review them with your billing team.',
      'compliance', 'high', 0, jsonb_build_object('rule', '8.11 negative A/R balances', 'credit_usd', abs(v_credit)));
  end if;

  -- place of service vs location type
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

-- =====================================================================
-- 8.12 SPECIALTY RULES PACK (rules are data in specialty_rules)
-- definition.type: max_per_encounter | not_together | units_max |
--                  together_without_modifier | dx_only | requires_modifier | flag_codes
-- =====================================================================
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

-- =====================================================================
-- 10.4 / 10.5 SCORING (fix text from fix_templates)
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

-- =====================================================================
-- Queue a run (the run-audit Edge Function does the work)
-- =====================================================================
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

-- pending exclusion reviews block publication (PRD 11.5)
create or replace function public.run_hold_reason(p_run uuid) returns text
language sql stable security definer set search_path = public as $$
  select case when exists (select 1 from exclusion_checks where run_id = p_run and result in ('possible_match','confirmed_match')
                           and review_decision is null)
              then 'Exclusion list match waiting for admin review' end
$$;

-- =====================================================================
-- Report payload (PRD 11.1-11.3): aggregates only, no patient data
-- =====================================================================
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

  -- collections trend by month (charges by DOS month, payments by check month)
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

  -- provider scorecards (Tier 1 = pattern data only, PRD 11.3)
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

-- appeal list download (claim-level: practice users + internal reviewers only)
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

-- client-side access log for report views / PDF downloads (PRD 11.5)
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

-- ---------- permissions ------------------------------------------------------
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
