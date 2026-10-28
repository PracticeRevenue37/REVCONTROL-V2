-- =====================================================================
-- Migration 0012: Tier 2 documentation audit + Phase 3
--   (PRD 4 Journeys B/C, 9.1-9.7, 10.1-10.3, 11.3, 19.1, 19.2)
--
--  * request_tier2(): stratified, seeded (reproducible) sample per provider
--  * chart notes are ingested and reviewed by Edge Functions (tier2, chart-review)
--  * create_chart_findings(): AI result -> findings with dollar values
--  * coder QA: queue, decisions, second review, agreement tracking
--  * score_tier2(): provider accuracy, undercoding / overcoding dollars
--  * action items, education sessions, 90-day re-audit comparison
-- Safe to re-run.
-- =====================================================================

alter table audit_runs add column if not exists source_run_id uuid references audit_runs(id);
alter table audit_runs add column if not exists reaudit_reminded_at timestamptz;
alter table sample_encounters add column if not exists service_type text;
alter table sample_encounters add column if not exists pick_rank int;
alter table sample_encounters add column if not exists qa_coder_id uuid references profiles(id);
alter table sample_encounters add column if not exists qa_started_at timestamptz;
alter table sample_encounters add column if not exists qa_completed_at timestamptz;
alter table sample_encounters add column if not exists created_at timestamptz default now();
alter table chart_notes add column if not exists created_at timestamptz default now();
alter table chart_notes add column if not exists char_count int;
alter table provider_scores add column if not exists encounters_reviewed int;
alter table provider_scores add column if not exists undercode_sample_usd numeric(12,2);
alter table provider_scores add column if not exists overcode_sample_usd numeric(12,2);
create unique index if not exists chart_notes_encounter_uq on chart_notes (sample_encounter_id);

-- ---------- prompt versions (seed; edited in /admin/prompts) ----------------
insert into prompt_versions (task, version, body, model, is_active)
select 'chart_review', 1, $p$You are a certified professional coder auditing one outpatient encounter.
Apply AMA CPT 2021+ office/outpatient E/M guidelines (MDM or total time), ICD-10-CM official guidelines, and CMS NCCI policy.
Judge only from the documentation provided. Do not assume undocumented work.
For every conclusion, quote the exact sentence(s) from the note that support it.
If documentation is ambiguous, say so and lower your confidence.
Return JSON only, matching the schema. No other text.

2021+ office E/M MDM levels: straightforward (99202/99212), low (99203/99213), moderate (99204/99214), high (99205/99215).
MDM needs 2 of 3 elements (problems, data, risk) at the level.
Total time on the date of service: 99202 15+, 99203 30+, 99204 45+, 99205 60+, 99212 10+, 99213 20+, 99214 30+, 99215 40+ minutes.

Schema:
{"encounter_id":"uuid","em_review":{"billed_code":"","method_used":"mdm|time","mdm":{"problems":{"level":"","evidence":""},"data":{"level":"","evidence":""},"risk":{"level":"","evidence":""},"overall":""},"time_documented_minutes":null,"supported_code":"","variance":"match|overcode|undercode|unsupported|missing_code","confidence":0.0,"rationale":""},
 "procedure_review":[{"billed_cpt":"","supported_cpt":"","units_billed":1,"units_supported":1,"variance":"","evidence":"","confidence":0.0,"rationale":""}],
 "diagnosis_review":[{"billed_icd10":"","specificity_ok":true,"supports_medical_necessity_for":[],"suggested_icd10":null,"evidence":"","confidence":0.0}],
 "modifier_review":[{"cpt":"","modifier":"","supported":true,"reason":"","evidence":"","confidence":0.0}],
 "documentation_gaps":[],"overall_variance":"match|overcode|undercode|mixed","needs_human_attention":false}
Use em_review null when no E/M code was billed and none is supported.$p$, 'claude-sonnet-4-5', true
where not exists (select 1 from prompt_versions where task = 'chart_review');

insert into prompt_versions (task, version, body, model, is_active)
select 'narrative', 1, $p$You write the executive summary of a medical billing audit report for a practice manager.
Rules:
- Use ONLY the numbers in the JSON you are given. Never calculate, round differently, estimate or invent any number.
- Write dollar amounts as whole dollars with commas (e.g. $24,859) and percentages exactly as given.
- Plain, calm language. No jargon without a short explanation. Each paragraph under 150 words.
- Compliance items are screening results, never "overpayments", "fraud" or "owed money". Do not add them to revenue.
- Do not mention patients or individuals other than provider names given in the findings.
Return JSON only, no other text: {"paragraphs": ["...", "...", "..."], "next_steps": ["...", "...", "..."]}
Paragraph 1: total opportunity and the biggest areas. Paragraph 2: revenue cycle health (denials, A/R, collections).
Paragraph 3: compliance items and what they mean. next_steps: three short actions based on the findings.$p$, 'claude-haiku-4-5', true
where not exists (select 1 from prompt_versions where task = 'narrative');

-- ---------- dollar value of a code for this payer (fee schedule, else Medicare PFS) --
create or replace function public.rate_for(p_org uuid, p_payer uuid, p_cpt text, p_pos text) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select fs.rate from fee_schedules fs where fs.org_id = p_org and fs.payer_id = p_payer and fs.cpt = p_cpt
       order by fs.modifier nulls first limit 1),
    (select case when p_pos in ('19','21','22','23','24','26','31','34','51','52','53','56','61') then m.facility_rate
                 else m.nonfacility_rate end from ref_mpfs m where m.cpt = p_cpt and m.modifier is null order by m.year desc limit 1),
    0)
$$;

-- =====================================================================
-- 9.1 SAMPLING: stratified by payer type, seeded, service-type mix
-- =====================================================================
create or replace function public.create_sample(p_run uuid, p_focus text[] default null) returns int
language plpgsql security definer set search_path = public as $$
declare
  run record; pr record; st record; v_n int; v_total int; v_alloc jsonb; v_seed text; v_picked int := 0; v_need int;
  v_type text; v_have int; v_swap record;
begin
  select * into run from audit_runs where id = p_run;
  v_n := coalesce(run.sample_size_per_provider, 10);
  v_seed := run.sample_seed::text;
  delete from sample_encounters where run_id = p_run;

  create temp table if not exists _pop (claim_id uuid, provider_id uuid, payer_group text, service_type text, rk text) on commit drop;
  truncate _pop;
  insert into _pop
  select c.id, c.provider_id,
         case when py.payer_type in ('medicare','medicare_advantage') then 'medicare'
              when py.payer_type in ('medicaid','medicaid_mco') then 'medicaid' else 'commercial' end,
         case when bool_or(cl.cpt like '992%') and bool_or(cl.cpt ~ '^[1-6]') then 'em_procedure'
              when bool_or(cl.cpt like '992%') then 'em_only' else 'procedure_only' end,
         md5(v_seed || c.id::text)
  from claims c join claim_lines cl on cl.claim_id = c.id left join payers py on py.id = c.payer_id
  where c.org_id = run.org_id and c.provider_id is not null and c.dos between run.period_start and run.period_end
  group by c.id, c.provider_id, py.payer_type
  having bool_or(cl.cpt like '992%' or cl.cpt ~ '^[1-6]');
  if p_focus is not null and exists (select 1 from _pop where service_type = any(p_focus)) then
    delete from _pop where not (service_type = any(p_focus));
  end if;

  for pr in select provider_id, count(*) n from _pop group by provider_id loop
    -- proportional allocation, at least 1 for payer groups with 10%+ of volume (largest remainder)
    select jsonb_object_agg(payer_group, alloc) into v_alloc from (
      select payer_group, greatest(case when share >= 0.10 then 1 else 0 end, base + case when rn <= extra then 1 else 0 end) alloc
      from (select payer_group, share, floor(share * least(v_n, pr.n)) base,
                   row_number() over (order by share * least(v_n, pr.n) - floor(share * least(v_n, pr.n)) desc) rn,
                   least(v_n, pr.n) - sum(floor(share * least(v_n, pr.n))) over () extra
            from (select payer_group, count(*)::numeric / pr.n share from _pop where provider_id = pr.provider_id group by 1) a) b) c;

    for st in select key, value::int n from jsonb_each_text(v_alloc) loop
      insert into sample_encounters (run_id, org_id, claim_id, provider_id, stratum, service_type, pick_rank)
      select p_run, run.org_id, claim_id, provider_id, payer_group || ':' || service_type, service_type,
             row_number() over (order by rk)
      from _pop where provider_id = pr.provider_id and payer_group = st.key order by rk limit st.n;
    end loop;
    -- trim if the minimum-per-group rule pushed us over n
    delete from sample_encounters where id in (
      select id from sample_encounters s join _pop p on p.claim_id = s.claim_id
      where s.run_id = p_run and s.provider_id = pr.provider_id
      order by s.pick_rank, p.rk offset least(v_n, pr.n));

    -- service mix: at least 2 E/M-only and 2 E/M + procedure visits when available
    foreach v_type in array array['em_only', 'em_procedure'] loop
      select count(*) into v_have from sample_encounters where run_id = p_run and provider_id = pr.provider_id and service_type = v_type;
      v_need := 2 - v_have;
      while v_need > 0 loop
        select p.* into v_swap from _pop p where p.provider_id = pr.provider_id and p.service_type = v_type
          and not exists (select 1 from sample_encounters s where s.run_id = p_run and s.claim_id = p.claim_id)
          order by p.rk limit 1;
        exit when v_swap is null or v_swap.claim_id is null;
        -- replace the lowest-ranked pick of an over-represented type, same payer group first
        update sample_encounters set claim_id = v_swap.claim_id, stratum = v_swap.payer_group || ':' || v_type, service_type = v_type
        where id = (select s.id from sample_encounters s where s.run_id = p_run and s.provider_id = pr.provider_id
                      and s.service_type <> v_type
                      and (select count(*) from sample_encounters s2 where s2.run_id = p_run and s2.provider_id = pr.provider_id
                             and s2.service_type = s.service_type) > 2
                    order by (split_part(s.stratum, ':', 1) = v_swap.payer_group) desc, s.pick_rank desc limit 1);
        exit when not found;
        v_need := v_need - 1;
      end loop;
    end loop;
  end loop;

  select count(*) into v_picked from sample_encounters where run_id = p_run;
  return v_picked;
end $$;

-- practice owner requests the documentation audit from a Tier 1 report (Journey B step 1)
create or replace function public.request_tier2(p_tier1_run uuid, p_sample_size int default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare t1 record; v_run uuid; v_size int; v_n int;
begin
  select * into t1 from audit_runs where id = p_tier1_run;
  if t1 is null or not (public.is_org_owner(t1.org_id) or public.is_admin()) then raise exception 'Audit not found'; end if;
  if t1.tier <> 1 or t1.status <> 'complete' then raise exception 'Tier 2 can be requested from a finished Tier 1 report'; end if;
  select id into v_run from audit_runs where source_run_id = p_tier1_run and tier = 2 and status <> 'failed' limit 1;
  if v_run is not null then return v_run; end if;
  v_size := least(30, greatest(5, coalesce(p_sample_size, get_setting('tier2.sample_size_default', 10)::int)));

  insert into audit_runs (org_id, tier, status, period_start, period_end, sample_seed, sample_size_per_provider, source_run_id, started_at)
  values (t1.org_id, 2, 'awaiting_notes', t1.period_start, t1.period_end,
          (floor(random() * 9e15))::bigint, v_size, p_tier1_run, now())
  returning id into v_run;
  v_n := public.create_sample(v_run);
  if v_n = 0 then raise exception 'No encounters with E/M or procedure lines were found for sampling'; end if;
  update organizations set lead_status = 'tier2_requested', tier2_requested_at = now() where id = t1.org_id;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), t1.org_id, 'request_tier2', 'audit_runs', v_run);
  return v_run;
end $$;

-- the note for an encounter cannot be found (becomes a documentation finding)
create or replace function public.mark_note_unavailable(p_encounter uuid, p_unavailable boolean default true) returns void
language plpgsql security definer set search_path = public as $$
declare e record;
begin
  select * into e from sample_encounters where id = p_encounter;
  if e is null or not public.is_practice_user(e.org_id) then raise exception 'Encounter not found'; end if;
  update sample_encounters set note_status = case when p_unavailable then 'unavailable'
         when exists (select 1 from chart_notes where sample_encounter_id = p_encounter) then 'uploaded' else 'awaiting' end
  where id = p_encounter;
end $$;

create or replace function public.start_chart_review(p_run uuid) returns int
language plpgsql security definer set search_path = public as $$
declare run record; v_wait int;
begin
  select * into run from audit_runs where id = p_run;
  if run is null or not (public.is_org_owner(run.org_id) or public.is_admin()) then raise exception 'Audit not found'; end if;
  if run.tier <> 2 or run.status not in ('awaiting_notes', 'failed') then raise exception 'This audit is not waiting for chart notes'; end if;
  select count(*) into v_wait from sample_encounters where run_id = p_run and note_status = 'awaiting';
  if v_wait > 0 then raise exception '% encounter(s) still need a chart note or "note unavailable"', v_wait; end if;
  update audit_runs set status = 'running' where id = p_run;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), run.org_id, 'start_chart_review', 'audit_runs', p_run);
  return (select count(*) from sample_encounters where run_id = p_run);
end $$;

-- facts the chart-review function sends to Claude (no patient identifiers)
create or replace function public.review_context(p_encounter uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'encounter_id', e.id,
    'facts', jsonb_build_object('specialty', coalesce(pr.specialty, o.specialty), 'pos', c.pos, 'dos', c.dos,
       'patient_status', case when exists (select 1 from claim_lines cl where cl.claim_id = c.id and cl.cpt between '99202' and '99205')
                              then 'new' else 'established' end,
       'payer_type', py.payer_type),
    'billed_lines', (select jsonb_agg(jsonb_build_object('cpt', cl.cpt, 'modifiers', cl.modifiers, 'units', cl.units,
                                                        'icd10', cl.icd10) order by cl.line_no)
                     from claim_lines cl where cl.claim_id = c.id),
    'ncci_edits', (select coalesce(jsonb_agg(distinct jsonb_build_object('column1', p.col1, 'column2', p.col2,
                                                   'modifier_indicator', p.modifier_indicator)), '[]')
                   from ref_ncci_ptp p where p.col1 in (select cpt from claim_lines where claim_id = c.id)
                     and p.col2 in (select cpt from claim_lines where claim_id = c.id)
                     and p.effective <= c.dos and (p.deletion is null or p.deletion > c.dos)))
  from sample_encounters e join claims c on c.id = e.claim_id
  left join providers pr on pr.id = e.provider_id left join payers py on py.id = c.payer_id
  join organizations o on o.id = e.org_id
  where e.id = p_encounter
$$;

-- =====================================================================
-- 9.5/9.6/10: AI result -> findings (called by chart-review after validation)
-- result._checks = {"evidence_missing": [...paths], "unknown_codes": [...]} added in code
-- =====================================================================
create or replace function public.create_chart_findings(p_encounter uuid, p_review uuid) returns int
language plpgsql security definer set search_path = public as $$
declare
  e record; c record; rv record; r jsonb; x jsonb; v_n int := 0; v_minconf numeric := get_setting('tier2.min_confidence', 0.7);
  v_var text; v_billed text; v_sup text; v_usd numeric; v_line record; v_dir finding_direction; v_sev severity;
  v_missing jsonb; v_attn boolean;
begin
  select * into e from sample_encounters where id = p_encounter;
  select * into c from claims where id = e.claim_id;
  delete from findings where sample_encounter_id = p_encounter and engine = 'chart_review';

  if e.note_status = 'unavailable' then
    insert into findings (run_id, org_id, engine, category, title, detail, provider_id, sample_encounter_id, direction, severity,
                          dollar_impact, evidence)
    values (e.run_id, e.org_id, 'chart_review', 'note_unavailable', format('Chart note not available for encounter on %s', c.dos),
      'Services without documentation cannot be supported if audited.', e.provider_id, p_encounter, 'compliance', 'medium', 0,
      jsonb_build_object('rule', '9.2 note unavailable', 'variance', 'unsupported', 'needs_human_attention', false));
    update sample_encounters set review_status = 'ai_done' where id = p_encounter;
    return 1;
  end if;

  select * into rv from ai_reviews where id = p_review;
  if rv is null or not coalesce(rv.valid, false) then
    insert into findings (run_id, org_id, engine, category, title, detail, provider_id, sample_encounter_id, direction, severity,
                          dollar_impact, evidence)
    values (e.run_id, e.org_id, 'chart_review', 'ai_unavailable', 'AI review unavailable - manual coder review',
      'The AI review failed or returned invalid output. A coder reviews this encounter manually.', e.provider_id, p_encounter,
      'info', 'low', 0, jsonb_build_object('rule', '18.2 AI unavailable', 'needs_human_attention', true));
    update sample_encounters set review_status = 'ai_failed' where id = p_encounter;
    return 1;
  end if;
  r := rv.result;
  v_missing := coalesce(r->'_checks'->'evidence_missing', '[]');

  -- E/M
  if jsonb_typeof(r->'em_review') = 'object' and coalesce(r->'em_review'->>'variance', 'match') <> 'match' then
    x := r->'em_review'; v_var := x->>'variance'; v_billed := x->>'billed_code'; v_sup := x->>'supported_code';
    select * into v_line from claim_lines where claim_id = c.id and cpt = v_billed limit 1;
    v_usd := case v_var
      when 'undercode' then greatest(0, rate_for(e.org_id, c.payer_id, v_sup, c.pos) - rate_for(e.org_id, c.payer_id, v_billed, c.pos))
      when 'missing_code' then rate_for(e.org_id, c.payer_id, v_sup, c.pos)
      when 'unsupported' then coalesce(nullif(v_line.paid, 0), rate_for(e.org_id, c.payer_id, v_billed, c.pos))
      else greatest(0, coalesce(nullif(v_line.paid, 0), rate_for(e.org_id, c.payer_id, v_billed, c.pos)) - rate_for(e.org_id, c.payer_id, v_sup, c.pos)) end;
    v_attn := coalesce((x->>'confidence')::numeric, 0) < v_minconf or coalesce((r->>'needs_human_attention')::boolean, false)
              or v_missing ? 'em_review';
    insert into findings (run_id, org_id, engine, category, title, detail, provider_id, claim_line_id, sample_encounter_id,
                          direction, severity, dollar_impact, evidence)
    values (e.run_id, e.org_id, 'chart_review', 'em_level',
      case when v_var = 'missing_code' then format('E/M %s documented but not billed', v_sup)
           when v_var = 'unsupported' then format('E/M %s not supported by the note', v_billed)
           else format('E/M billed %s, documentation supports %s', v_billed, coalesce(v_sup, 'a different level')) end,
      x->>'rationale', e.provider_id, v_line.id, p_encounter,
      (case when v_var in ('undercode','missing_code') then 'undercode' else 'overcode' end)::finding_direction,
      (case when v_var = 'unsupported' then 'high' else 'medium' end)::severity, round(v_usd, 2),
      jsonb_build_object('rule', '9.5 E/M review', 'variance', v_var, 'billed', v_billed, 'supported', v_sup,
        'method', x->>'method_used', 'mdm', x->'mdm', 'time_minutes', x->'time_documented_minutes',
        'confidence', x->'confidence', 'quotes', (select coalesce(jsonb_agg(q), '[]') from (
            select x->'mdm'->'problems'->>'evidence' q union all select x->'mdm'->'data'->>'evidence'
            union all select x->'mdm'->'risk'->>'evidence') qq where q is not null and q <> ''),
        'evidence_found', not (v_missing ? 'em_review'), 'needs_human_attention', v_attn, 'ai_review_id', p_review));
    v_n := v_n + 1;
  end if;

  -- procedures
  for x in select * from jsonb_array_elements(coalesce(r->'procedure_review', '[]')) loop
    continue when coalesce(x->>'variance', 'match') = 'match';
    v_var := x->>'variance'; v_billed := x->>'billed_cpt'; v_sup := x->>'supported_cpt';
    select * into v_line from claim_lines where claim_id = c.id and cpt = v_billed limit 1;
    v_usd := case v_var
      when 'undercode' then greatest(0, rate_for(e.org_id, c.payer_id, v_sup, c.pos) * coalesce((x->>'units_supported')::numeric, 1)
                                        - rate_for(e.org_id, c.payer_id, v_billed, c.pos) * coalesce((x->>'units_billed')::numeric, 1))
      when 'missing_code' then rate_for(e.org_id, c.payer_id, v_sup, c.pos) * coalesce((x->>'units_supported')::numeric, 1)
      when 'unsupported' then coalesce(nullif(v_line.paid, 0), rate_for(e.org_id, c.payer_id, v_billed, c.pos) * coalesce((x->>'units_billed')::numeric, 1))
      else greatest(0, rate_for(e.org_id, c.payer_id, v_billed, c.pos) * coalesce((x->>'units_billed')::numeric, 1)
                       - rate_for(e.org_id, c.payer_id, coalesce(v_sup, v_billed), c.pos) * coalesce((x->>'units_supported')::numeric, 0)) end;
    insert into findings (run_id, org_id, engine, category, title, detail, provider_id, claim_line_id, sample_encounter_id,
                          direction, severity, dollar_impact, evidence)
    values (e.run_id, e.org_id, 'chart_review', 'procedure',
      case when v_var = 'missing_code' then format('Procedure %s documented but not billed', v_sup)
           when v_var = 'unsupported' then format('Procedure %s not supported by the note', v_billed)
           else format('Procedure billed %s x%s, supported %s x%s', v_billed, coalesce(x->>'units_billed', '1'),
                       coalesce(v_sup, '-'), coalesce(x->>'units_supported', '-')) end,
      x->>'rationale', e.provider_id, v_line.id, p_encounter,
      (case when v_var in ('undercode','missing_code') then 'undercode' else 'overcode' end)::finding_direction,
      (case when v_var = 'unsupported' then 'high' else 'medium' end)::severity, round(v_usd, 2),
      jsonb_build_object('rule', '9.5 procedure review', 'variance', v_var, 'billed', v_billed, 'supported', v_sup,
        'units_billed', x->'units_billed', 'units_supported', x->'units_supported', 'confidence', x->'confidence',
        'quotes', jsonb_build_array(x->>'evidence'), 'evidence_found', not (v_missing ? ('procedure:' || v_billed)),
        'needs_human_attention', coalesce((x->>'confidence')::numeric, 0) < v_minconf or v_missing ? ('procedure:' || v_billed),
        'ai_review_id', p_review));
    v_n := v_n + 1;
  end loop;

  -- modifiers
  for x in select * from jsonb_array_elements(coalesce(r->'modifier_review', '[]')) loop
    continue when coalesce((x->>'supported')::boolean, true);
    select * into v_line from claim_lines where claim_id = c.id and cpt = x->>'cpt' limit 1;
    insert into findings (run_id, org_id, engine, category, title, detail, provider_id, claim_line_id, sample_encounter_id,
                          direction, severity, dollar_impact, evidence)
    values (e.run_id, e.org_id, 'chart_review', 'modifier', format('Modifier %s on %s not supported', x->>'modifier', x->>'cpt'),
      x->>'reason', e.provider_id, v_line.id, p_encounter, 'overcode', 'high',
      round(coalesce(nullif(v_line.paid, 0), rate_for(e.org_id, c.payer_id, x->>'cpt', c.pos)), 2),
      jsonb_build_object('rule', '9.5 modifier review', 'variance', 'unsupported', 'cpt', x->>'cpt', 'modifier', x->>'modifier',
        'confidence', x->'confidence', 'quotes', jsonb_build_array(x->>'evidence'),
        'evidence_found', not (v_missing ? ('modifier:' || (x->>'cpt'))),
        'needs_human_attention', coalesce((x->>'confidence')::numeric, 0) < v_minconf, 'ai_review_id', p_review));
    v_n := v_n + 1;
  end loop;

  -- diagnoses (specificity; no dollar value)
  for x in select * from jsonb_array_elements(coalesce(r->'diagnosis_review', '[]')) loop
    continue when coalesce((x->>'specificity_ok')::boolean, true) and x->>'suggested_icd10' is null;
    insert into findings (run_id, org_id, engine, category, title, detail, provider_id, sample_encounter_id, direction, severity,
                          dollar_impact, evidence)
    values (e.run_id, e.org_id, 'chart_review', 'diagnosis',
      format('Diagnosis %s could be more specific%s', x->>'billed_icd10',
             case when x->>'suggested_icd10' is not null then ' (' || (x->>'suggested_icd10') || ')' else '' end),
      'Diagnosis specificity supports medical necessity.', e.provider_id, p_encounter, 'info', 'low', 0,
      jsonb_build_object('rule', '9.5 diagnosis review', 'variance', 'match', 'billed', x->>'billed_icd10',
        'supported', x->>'suggested_icd10', 'confidence', x->'confidence', 'quotes', jsonb_build_array(x->>'evidence'),
        'unknown_code', coalesce(r->'_checks'->'unknown_codes', '[]') ? coalesce(x->>'suggested_icd10', ''),
        'needs_human_attention', coalesce((x->>'confidence')::numeric, 0) < v_minconf, 'ai_review_id', p_review));
    v_n := v_n + 1;
  end loop;

  if jsonb_array_length(coalesce(r->'documentation_gaps', '[]')) > 0 then
    insert into findings (run_id, org_id, engine, category, title, detail, provider_id, sample_encounter_id, direction, severity,
                          dollar_impact, evidence)
    values (e.run_id, e.org_id, 'chart_review', 'documentation_gap', 'Documentation gaps noted',
      (select string_agg(g, '; ') from jsonb_array_elements_text(r->'documentation_gaps') g), e.provider_id, p_encounter,
      'info', 'low', 0, jsonb_build_object('rule', '9.5 documentation gaps', 'variance', 'match', 'ai_review_id', p_review,
                                           'needs_human_attention', false));
    v_n := v_n + 1;
  end if;

  update findings set fix_recommendation = public.fix_for('chart_review', category) where sample_encounter_id = p_encounter;
  update sample_encounters set review_status = 'ai_done' where id = p_encounter;
  return v_n;
end $$;

-- =====================================================================
-- 9.7 CODER QA
-- =====================================================================
create or replace function public.require_reviewer(p_org uuid) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_internal_reviewer() and public.is_member(p_org)) then
    raise exception 'Only an assigned coder or an admin can do this';
  end if;
end $$;

create or replace function public.qa_queue() returns table (
  encounter_id uuid, run_id uuid, org_id uuid, org_name text, provider text, dos date, codes text, review_status text,
  needs_attention boolean, open_findings int, total_findings int, run_created timestamptz)
language sql stable security definer set search_path = public as $$
  select e.id, e.run_id, e.org_id, o.name, pr.full_name, c.dos,
         (select string_agg(cl.cpt || coalesce('-' || nullif(array_to_string(cl.modifiers, ','), ''), ''), ', ' order by cl.line_no)
            from claim_lines cl where cl.claim_id = c.id),
         e.review_status,
         exists (select 1 from findings f where f.sample_encounter_id = e.id and coalesce((f.evidence->>'needs_human_attention')::boolean, false)),
         (select count(*)::int from findings f where f.sample_encounter_id = e.id and f.status = 'open'),
         (select count(*)::int from findings f where f.sample_encounter_id = e.id),
         r.created_at
  from sample_encounters e join audit_runs r on r.id = e.run_id join organizations o on o.id = e.org_id
  join claims c on c.id = e.claim_id left join providers pr on pr.id = e.provider_id
  where public.is_internal_reviewer() and public.is_member(e.org_id)
    and r.status in ('running', 'qa_pending') and e.review_status in ('ai_done', 'ai_failed')
  order by r.created_at, 9 desc, c.dos
$$;

create or replace function public.qa_encounter(p_encounter uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare e record; v jsonb;
begin
  select * into e from sample_encounters where id = p_encounter;
  if e is null then raise exception 'Encounter not found'; end if;
  perform public.require_reviewer(e.org_id);
  update sample_encounters set qa_started_at = coalesce(qa_started_at, now()), qa_coder_id = coalesce(qa_coder_id, auth.uid())
   where id = p_encounter;
  select jsonb_build_object(
    'encounter', jsonb_build_object('id', e.id, 'run_id', e.run_id, 'org', o.name, 'provider', pr.full_name,
       'specialty', coalesce(pr.specialty, o.specialty), 'dos', c.dos, 'pos', c.pos, 'payer_type', py.payer_type,
       'note_status', e.note_status, 'review_status', e.review_status, 'stratum', e.stratum),
    'billed_lines', (select jsonb_agg(jsonb_build_object('cpt', cl.cpt, 'modifiers', cl.modifiers, 'units', cl.units,
                       'icd10', cl.icd10, 'charge', cl.charge, 'paid', cl.paid) order by cl.line_no) from claim_lines cl where cl.claim_id = c.id),
    'ai', (select jsonb_build_object('model', a.model, 'valid', a.valid, 'result', a.result, 'prompt_version',
              (select version from prompt_versions pv where pv.id = a.prompt_version_id))
           from ai_reviews a where a.sample_encounter_id = e.id order by a.created_at desc limit 1),
    'findings', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'category', f.category, 'title', f.title, 'detail', f.detail,
                   'direction', f.direction, 'severity', f.severity, 'dollar_impact', f.dollar_impact, 'status', f.status,
                   'evidence', f.evidence,
                   'decisions', (select coalesce(jsonb_agg(jsonb_build_object('decision', q.decision, 'reason', q.reason,
                                   'coder', p.full_name, 'second', q.is_second_review, 'at', q.decided_at, 'edited', q.edited_values)
                                   order by q.decided_at), '[]') from qa_reviews q left join profiles p on p.id = q.coder_id
                                 where q.finding_id = f.id))
                 order by coalesce((f.evidence->>'needs_human_attention')::boolean, false) desc, f.dollar_impact desc), '[]')
                 from findings f where f.sample_encounter_id = e.id))
    into v
  from claims c join organizations o on o.id = e.org_id left join providers pr on pr.id = e.provider_id
  left join payers py on py.id = c.payer_id where c.id = e.claim_id;
  return v;
end $$;

create or replace function public.qa_decide(p_finding uuid, p_decision text, p_edited jsonb default null, p_reason text default null)
returns text language plpgsql security definer set search_path = public as $$
declare
  f record; v_needs_second boolean; v_first record; v_status text; v_usd numeric; c record; e record; v_var text;
begin
  select * into f from findings where id = p_finding;
  if f is null or f.engine <> 'chart_review' then raise exception 'Finding not found'; end if;
  perform public.require_reviewer(f.org_id);
  if p_decision not in ('accept','edit','reject') then raise exception 'Decision must be accept, edit or reject'; end if;
  if p_decision in ('edit','reject') and coalesce(trim(p_reason), '') = '' then raise exception 'A reason is required for Edit and Reject'; end if;
  if f.status <> 'open' then raise exception 'This finding already has a final decision'; end if;

  v_needs_second := (f.direction = 'overcode' and f.dollar_impact > get_setting('tier2.second_review_usd', 500))
                    or f.evidence->>'variance' = 'unsupported';
  select * into v_first from qa_reviews where finding_id = p_finding and not is_second_review order by decided_at limit 1;

  if v_needs_second and v_first.id is not null then
    if v_first.coder_id = auth.uid() and not public.is_admin() then
      raise exception 'A second coder (or an admin) must sign off on this finding';
    end if;
    insert into qa_reviews (finding_id, org_id, coder_id, decision, edited_values, reason, is_second_review)
    values (p_finding, f.org_id, auth.uid(), p_decision, p_edited, nullif(trim(p_reason), ''), true);
  else
    insert into qa_reviews (finding_id, org_id, coder_id, decision, edited_values, reason, is_second_review)
    values (p_finding, f.org_id, auth.uid(), p_decision, p_edited, nullif(trim(p_reason), ''), false);
    if v_needs_second then
      update findings set evidence = evidence || jsonb_build_object('second_review_pending', true) where id = p_finding;
      return 'second_review_needed';
    end if;
  end if;

  v_status := case p_decision when 'accept' then 'qa_accepted' when 'edit' then 'qa_edited' else 'qa_rejected' end;
  if p_decision = 'edit' and p_edited is not null then
    select * into e from sample_encounters where id = f.sample_encounter_id;
    select * into c from claims where id = e.claim_id;
    v_var := coalesce(p_edited->>'variance', f.evidence->>'variance');
    v_usd := coalesce((p_edited->>'dollar_impact')::numeric,
      case when p_edited ? 'supported' and f.evidence ? 'billed' then
        abs(rate_for(f.org_id, c.payer_id, p_edited->>'supported', c.pos) - rate_for(f.org_id, c.payer_id, f.evidence->>'billed', c.pos))
      else f.dollar_impact end);
    update findings set
      detail = coalesce(p_edited->>'rationale', detail),
      direction = case when v_var in ('undercode','missing_code') then 'undercode'::finding_direction
                       when v_var in ('overcode','unsupported') then 'overcode'::finding_direction else direction end,
      dollar_impact = round(v_usd, 2),
      title = case when p_edited ? 'supported' then title || ' (coder: ' || (p_edited->>'supported') || ')' else title end,
      evidence = (evidence - 'second_review_pending') || jsonb_build_object('coder_edit', p_edited, 'variance', v_var)
    where id = p_finding;
  else
    update findings set evidence = evidence - 'second_review_pending' where id = p_finding;
  end if;
  update findings set status = v_status where id = p_finding;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), f.org_id, 'update_finding', 'findings', p_finding);
  return v_status;
end $$;

-- coder adds a finding by hand (e.g. when the AI review failed)
create or replace function public.qa_add_finding(p_encounter uuid, p_category text, p_title text, p_direction text,
  p_dollar numeric, p_billed text default null, p_supported text default null, p_reason text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare e record; v_id uuid;
begin
  select * into e from sample_encounters where id = p_encounter;
  if e is null then raise exception 'Encounter not found'; end if;
  perform public.require_reviewer(e.org_id);
  insert into findings (run_id, org_id, engine, category, title, detail, provider_id, sample_encounter_id, direction, severity,
                        dollar_impact, evidence, status, fix_recommendation)
  values (e.run_id, e.org_id, 'chart_review', coalesce(p_category, 'em_level'), p_title, p_reason, e.provider_id, p_encounter,
          p_direction::finding_direction, 'medium', coalesce(p_dollar, 0),
          jsonb_build_object('rule', '9.7 coder-entered finding', 'variance', case p_direction when 'undercode' then 'undercode'
                             when 'overcode' then 'overcode' else 'match' end, 'billed', p_billed, 'supported', p_supported,
                             'coder_entered', true),
          'qa_edited', public.fix_for('chart_review', p_category))
  returning id into v_id;
  insert into qa_reviews (finding_id, org_id, coder_id, decision, reason) values (v_id, e.org_id, auth.uid(), 'edit', coalesce(p_reason, 'Coder-entered'));
  return v_id;
end $$;

create or replace function public.qa_complete_encounter(p_encounter uuid) returns text
language plpgsql security definer set search_path = public as $$
declare e record; v_open int; v_left int;
begin
  select * into e from sample_encounters where id = p_encounter;
  if e is null then raise exception 'Encounter not found'; end if;
  perform public.require_reviewer(e.org_id);
  select count(*) into v_open from findings where sample_encounter_id = p_encounter and status = 'open'
     and category <> 'ai_unavailable';
  if v_open > 0 then raise exception '% finding(s) still need a decision', v_open; end if;
  update findings set status = 'qa_rejected' where sample_encounter_id = p_encounter and category = 'ai_unavailable' and status = 'open';
  update sample_encounters set review_status = 'qa_complete', qa_completed_at = now(), qa_coder_id = coalesce(qa_coder_id, auth.uid())
   where id = p_encounter;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), e.org_id, 'qa_complete', 'sample_encounters', p_encounter);
  select count(*) into v_left from sample_encounters where run_id = e.run_id and review_status <> 'qa_complete';
  if v_left = 0 then
    perform public.score_tier2(e.run_id);
    return 'run_scoring';
  end if;
  return 'encounter_complete';
end $$;

-- agreement rate = accepted / total first decisions (PRD 9.7)
create or replace function public.qa_agreement_stats() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  return jsonb_build_object(
    'by_prompt', (select coalesce(jsonb_agg(t), '[]') from (
        select pv.id as prompt_version_id, pv.task, pv.version, pv.model, pv.is_active,
               count(distinct a.sample_encounter_id) encounters, count(q.*) decisions,
               count(q.*) filter (where q.decision = 'accept') accepted,
               round(100.0 * count(q.*) filter (where q.decision = 'accept') / nullif(count(q.*), 0), 1) agreement_pct,
               (count(distinct a.sample_encounter_id) >= 50 and
                100.0 * count(q.*) filter (where q.decision = 'accept') / nullif(count(q.*), 0) < 90) as flagged
        from prompt_versions pv
        left join ai_reviews a on a.prompt_version_id = pv.id
        left join findings f on f.sample_encounter_id = a.sample_encounter_id and f.engine = 'chart_review'
                            and (f.evidence->>'ai_review_id')::uuid = a.id
        left join qa_reviews q on q.finding_id = f.id and not q.is_second_review
        where pv.task = 'chart_review' group by pv.id order by pv.version desc) t),
    'by_category', (select coalesce(jsonb_agg(t), '[]') from (
        select f.category, count(*) decisions, count(*) filter (where q.decision = 'accept') accepted,
               round(100.0 * count(*) filter (where q.decision = 'accept') / nullif(count(*), 0), 1) agreement_pct
        from qa_reviews q join findings f on f.id = q.finding_id
        where not q.is_second_review and not coalesce((f.evidence->>'coder_entered')::boolean, false) group by 1 order by 1) t),
    'by_coder', (select coalesce(jsonb_agg(t), '[]') from (
        select p.full_name coder, count(*) decisions, count(*) filter (where q.decision = 'accept') accepted,
               round(100.0 * count(*) filter (where q.decision = 'accept') / nullif(count(*), 0), 1) agreement_pct,
               round(avg(extract(epoch from (e.qa_completed_at - e.qa_started_at)) / 60)::numeric, 1) avg_minutes_per_encounter
        from qa_reviews q join profiles p on p.id = q.coder_id join findings f on f.id = q.finding_id
        left join sample_encounters e on e.id = f.sample_encounter_id
        where not q.is_second_review group by 1 order by 1) t));
end $$;

-- =====================================================================
-- 10.1-10.3 TIER 2 SCORING
-- =====================================================================
create or replace function public.score_tier2(p_run uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  run record; p record; v_pass numeric := get_setting('tier2.band_pass_pct', 95); v_imp numeric := get_setting('tier2.band_improve_pct', 85);
  v_days numeric; v_totals jsonb; v_lines int; v_over int; v_under int; v_enc int; v_vol numeric; v_us numeric; v_os numeric;
begin
  select * into run from audit_runs where id = p_run;
  v_days := greatest(run.period_end - run.period_start + 1, 1);
  delete from provider_scores where run_id = p_run;

  -- recurring issues after education are high (PRD 19.2)
  if run.baseline_run_id is not null then
    update findings f set severity = 'high', evidence = f.evidence || '{"recurring_after_education": true}'
    where f.run_id = p_run and f.engine = 'chart_review' and f.status in ('qa_accepted','qa_edited')
      and exists (select 1 from findings b where b.run_id = run.baseline_run_id and b.provider_id = f.provider_id
                  and b.category = f.category and b.status in ('qa_accepted','qa_edited'));
  end if;

  for p in select distinct provider_id from sample_encounters where run_id = p_run and provider_id is not null loop
    -- decision lines: 1 per E/M, 1 per other procedure line, 1 per modifier 25/59/X decision
    select count(*) + count(*) filter (where cl.modifiers && array['25','59','XE','XP','XS','XU'])
      into v_lines
    from sample_encounters e join claim_lines cl on cl.claim_id = e.claim_id
    where e.run_id = p_run and e.provider_id = p.provider_id;
    select count(*) filter (where f.direction = 'overcode'), count(*) filter (where f.direction = 'undercode'),
           coalesce(sum(f.dollar_impact) filter (where f.direction = 'undercode'), 0),
           coalesce(sum(f.dollar_impact) filter (where f.direction = 'overcode'), 0)
      into v_over, v_under, v_us, v_os
    from findings f where f.run_id = p_run and f.provider_id = p.provider_id and f.engine = 'chart_review'
      and f.status in ('qa_accepted','qa_edited') and f.category in ('em_level','procedure','modifier','note_unavailable');
    v_lines := greatest(v_lines, v_over + v_under, 1);
    select count(*) into v_enc from sample_encounters where run_id = p_run and provider_id = p.provider_id;
    select count(*) * 365.0 / v_days into v_vol from claims
     where org_id = run.org_id and provider_id = p.provider_id and dos between run.period_start and run.period_end;

    insert into provider_scores (run_id, provider_id, org_id, lines_reviewed, encounters_reviewed, accuracy_pct, overcode_pct,
                                 undercode_pct, undercode_sample_usd, overcode_sample_usd, undercode_usd, overcode_risk_usd, band)
    values (p_run, p.provider_id, run.org_id, v_lines, v_enc,
      round(100.0 * (v_lines - v_over - v_under) / v_lines, 2), round(100.0 * v_over / v_lines, 2), round(100.0 * v_under / v_lines, 2),
      round(v_us, 2), round(v_os, 2),
      round(v_us / greatest(v_enc, 1) * v_vol, 2), round(v_os / greatest(v_enc, 1) * v_vol, 2),
      case when 100.0 * (v_lines - v_over - v_under) / v_lines >= v_pass then 'Pass'
           when 100.0 * (v_lines - v_over - v_under) / v_lines >= v_imp then 'Needs improvement'
           else 'Focused review recommended' end);
  end loop;

  update findings f set priority_score = greatest(1, least(100, round(
      0.5 * coalesce(s.fin, 0) + 0.5 * case f.severity when 'critical' then 100 when 'high' then 75
                                              when 'medium' then 50 when 'low' then 25 else 0 end)))
  from (select id, case when dollar_impact > 0 then 100 * percent_rank() over (partition by (dollar_impact > 0) order by dollar_impact) end fin
        from findings where run_id = p_run) s
  where f.id = s.id;

  select jsonb_build_object(
    'encounters_sampled', (select count(*) from sample_encounters where run_id = p_run),
    'notes_unavailable', (select count(*) from sample_encounters where run_id = p_run and note_status = 'unavailable'),
    'lines_reviewed', sum(lines_reviewed),
    'accuracy_pct', round(100.0 * sum(lines_reviewed * accuracy_pct / 100) / nullif(sum(lines_reviewed), 0), 2),
    'undercode_sample_usd', coalesce(sum(undercode_sample_usd), 0), 'undercode_annual_usd', coalesce(sum(undercode_usd), 0),
    'overcode_sample_usd', coalesce(sum(overcode_sample_usd), 0), 'overcode_projected_usd', coalesce(sum(overcode_risk_usd), 0),
    'headline_usd', coalesce(sum(undercode_usd), 0),
    'compliance_items', (select jsonb_build_object('critical', count(*) filter (where severity = 'critical'),
        'high', count(*) filter (where severity = 'high'), 'medium', count(*) filter (where severity = 'medium'),
        'low', count(*) filter (where severity = 'low'))
        from findings where run_id = p_run and direction in ('overcode','compliance') and status in ('qa_accepted','qa_edited')),
    'label', 'Projected annual undercoding (illustrative, not a statistically valid extrapolation)')
  into v_totals from provider_scores where run_id = p_run;

  update audit_runs set status = 'scoring', totals = coalesce(totals, '{}') || v_totals where id = p_run;
  return v_totals;
end $$;

-- Tier 2 part of the report payload (aggregates only; encounter detail comes from tier2_encounter_detail)
create or replace function public.tier2_payload(p_run uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare run record; t jsonb; v jsonb;
begin
  select * into run from audit_runs where id = p_run;
  t := coalesce(run.totals, '{}');
  v := jsonb_build_object(
    'headline', jsonb_build_object('usd', coalesce((t->>'undercode_annual_usd')::numeric, 0),
      'label', 'Projected annual missed revenue from undercoding (illustrative)',
      'buckets', jsonb_build_object('undercoding_sample_usd', coalesce((t->>'undercode_sample_usd')::numeric, 0),
                                    'undercoding_annual_usd', coalesce((t->>'undercode_annual_usd')::numeric, 0)),
      'compliance', coalesce(t->'compliance_items', '{}')),
    'tier2', jsonb_build_object(
      'encounters_sampled', t->'encounters_sampled', 'notes_unavailable', t->'notes_unavailable',
      'lines_reviewed', t->'lines_reviewed', 'accuracy_pct', t->'accuracy_pct', 'sample_seed', run.sample_seed,
      'sample_size_per_provider', run.sample_size_per_provider,
      'undercoding', jsonb_build_object('sample_usd', t->'undercode_sample_usd', 'annual_estimate_usd', t->'undercode_annual_usd',
        'label', 'Illustrative, not a statistically valid extrapolation (10-encounter probe).'),
      'overcoding', jsonb_build_object('sample_usd', t->'overcode_sample_usd', 'projected_low_usd', t->'overcode_sample_usd',
        'projected_high_usd', t->'overcode_projected_usd',
        'label', 'Potential exposure identified by screening. This is not an overpayment determination.')),
    'kpis', '[]'::jsonb,
    'scorecards', (select coalesce(jsonb_agg(jsonb_build_object('provider_id', pr.id, 'name', pr.full_name,
        'specialty', pr.specialty, 'encounters_reviewed', s.encounters_reviewed, 'lines_reviewed', s.lines_reviewed,
        'accuracy_pct', s.accuracy_pct, 'band', s.band, 'overcode_pct', s.overcode_pct, 'undercode_pct', s.undercode_pct,
        'dollars_missed', s.undercode_usd, 'dollars_missed_sample', s.undercode_sample_usd,
        'dollars_at_risk', s.overcode_risk_usd, 'dollars_at_risk_sample', s.overcode_sample_usd,
        'mod25_rate_pct', (select round(100.0 * count(*) filter (where '25' = any(cl.modifiers)) / nullif(count(*), 0), 2)
                           from claims c join claim_lines cl on cl.claim_id = c.id
                           where c.provider_id = pr.id and c.dos between run.period_start and run.period_end and cl.cpt like '992%'),
        'em_distribution', (select jsonb_object_agg(cpt, pct) from (
            select cl.cpt, round(100.0 * count(*) / sum(count(*)) over (), 2) pct from claims c join claim_lines cl on cl.claim_id = c.id
            where c.provider_id = pr.id and c.dos between run.period_start and run.period_end and cl.cpt between '99212' and '99215'
            group by cl.cpt) d),
        'top_issues', (select coalesce(jsonb_agg(jsonb_build_object('title', f.title, 'severity', f.severity,
                        'dollar_impact', f.dollar_impact)), '[]') from (select * from findings f where f.run_id = p_run
                        and f.provider_id = pr.id and f.status in ('qa_accepted','qa_edited') and f.direction in ('overcode','undercode')
                        order by f.priority_score desc nulls last limit 3) f),
        'education_focus', (select case f.category when 'em_level' then 'E/M level selection (MDM or time)'
                              when 'modifier' then 'Modifier 25 and 59 documentation' when 'procedure' then 'Procedure documentation and units'
                              when 'note_unavailable' then 'Chart completion and record keeping' else 'Documentation to support the codes billed' end
                            from findings f where f.run_id = p_run and f.provider_id = pr.id and f.status in ('qa_accepted','qa_edited')
                            group by f.category order by count(*) desc limit 1))
        order by pr.full_name), '[]')
      from provider_scores s join providers pr on pr.id = s.provider_id where s.run_id = p_run));
  if run.baseline_run_id is not null then
    v := v || jsonb_build_object('comparison', public.reaudit_comparison(p_run));
  end if;
  return v;
end $$;

-- client-visible encounter detail after QA (claim-level: not for sales)
create or replace function public.tier2_encounter_detail(p_run uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare run record;
begin
  select * into run from audit_runs where id = p_run;
  if run is null or not public.can_see_phi(run.org_id) then raise exception 'Not allowed'; end if;
  if not public.is_internal_reviewer() and not exists (select 1 from reports where run_id = p_run and published_at is not null
                                                        and unpublished_at is null) then
    return '[]';
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('encounter_id', e.id, 'dos', c.dos, 'provider', pr.full_name,
            'stratum', e.stratum, 'note_status', e.note_status,
            'billed', (select string_agg(cl.cpt || coalesce('-' || nullif(array_to_string(cl.modifiers, ','), ''), ''), ', ' order by cl.line_no)
                       from claim_lines cl where cl.claim_id = c.id),
            'findings', (select coalesce(jsonb_agg(jsonb_build_object('title', f.title, 'direction', f.direction,
                           'billed', f.evidence->>'billed', 'supported', coalesce(f.evidence->'coder_edit'->>'supported', f.evidence->>'supported'),
                           'rationale', f.detail, 'evidence', f.evidence->'quotes', 'dollar_impact', f.dollar_impact)), '[]')
                         from findings f where f.sample_encounter_id = e.id and f.status in ('qa_accepted','qa_edited')))
          order by pr.full_name, c.dos), '[]')
    from sample_encounters e join claims c on c.id = e.claim_id left join providers pr on pr.id = e.provider_id
    where e.run_id = p_run);
end $$;

-- =====================================================================
-- 19.1 ACTION ITEMS + EDUCATION
-- =====================================================================
create table if not exists action_items (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  run_id uuid references audit_runs(id) on delete cascade,
  finding_id uuid references findings(id) on delete set null,
  title text not null,
  owner text,
  type text not null check (type in ('education','template_fix','workflow_fix','ehr_setting')),
  due_date date,
  status text not null default 'open' check (status in ('open','in_progress','done')),
  completed_at timestamptz,
  notes text,
  created_by uuid references profiles(id),
  created_at timestamptz default now()
);
create table if not exists education_sessions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  provider_id uuid references providers(id),
  topic text not null,
  session_date date not null,
  trainer text,
  materials_link text,
  finding_ids uuid[] default '{}',
  created_by uuid references profiles(id),
  created_at timestamptz default now()
);
alter table action_items enable row level security;
alter table education_sessions enable row level security;
drop policy if exists action_items_read on action_items;
drop policy if exists education_sessions_read on education_sessions;
create policy action_items_read on action_items for select to authenticated using (public.is_member(org_id));
create policy education_sessions_read on education_sessions for select to authenticated using (public.is_member(org_id));

create or replace function public.can_manage_actions(p_org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_practice_user(p_org) or (public.is_internal_reviewer() and public.is_member(p_org))
$$;

create or replace function public.save_action_item(p_id uuid, p_run uuid, p_finding uuid, p_title text, p_type text,
  p_owner text, p_due date, p_status text, p_notes text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_org uuid; v_id uuid := p_id; v_title text := p_title;
begin
  if p_id is not null then select org_id into v_org from action_items where id = p_id;
  else select org_id into v_org from audit_runs where id = p_run; end if;
  if v_org is null or not public.can_manage_actions(v_org) then raise exception 'Not allowed'; end if;
  if v_title is null and p_finding is not null then
    select coalesce(fix_recommendation, title) into v_title from findings where id = p_finding and org_id = v_org;
  end if;
  if coalesce(trim(v_title), '') = '' then raise exception 'Title is required'; end if;
  if p_id is null then
    insert into action_items (org_id, run_id, finding_id, title, owner, type, due_date, status, notes, created_by)
    values (v_org, p_run, p_finding, v_title, p_owner, coalesce(p_type, 'template_fix'), p_due, coalesce(p_status, 'open'), p_notes, auth.uid())
    returning id into v_id;
  else
    update action_items set title = v_title, owner = p_owner, type = coalesce(p_type, type), due_date = p_due,
      status = coalesce(p_status, status), notes = p_notes,
      completed_at = case when coalesce(p_status, status) = 'done' then coalesce(completed_at, now()) else null end
    where id = p_id;
  end if;
  return v_id;
end $$;

create or replace function public.log_education_session(p_provider uuid, p_topic text, p_date date, p_trainer text,
  p_link text, p_finding_ids uuid[]) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_org uuid; v_id uuid;
begin
  select org_id into v_org from providers where id = p_provider;
  if v_org is null or not public.can_manage_actions(v_org) then raise exception 'Not allowed'; end if;
  insert into education_sessions (org_id, provider_id, topic, session_date, trainer, materials_link, finding_ids, created_by)
  values (v_org, p_provider, p_topic, p_date, p_trainer, p_link, coalesce(p_finding_ids, '{}'), auth.uid()) returning id into v_id;
  return v_id;
end $$;

-- =====================================================================
-- 19.2 90-DAY RE-AUDIT
-- =====================================================================
create or replace function public.start_reaudit(p_baseline_run uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare b record; v_start date; v_end date; v_run uuid; v_focus text[]; v_n int;
begin
  select * into b from audit_runs where id = p_baseline_run;
  if b is null or not (public.is_org_owner(b.org_id) or public.is_admin()) then raise exception 'Audit not found'; end if;
  if b.tier <> 2 or b.status <> 'complete' then raise exception 'A re-audit starts from a finished Tier 2 audit'; end if;
  select coalesce(max(session_date), b.finished_at::date) into v_start from education_sessions where org_id = b.org_id;
  v_end := v_start + 90;
  if not exists (select 1 from claims where org_id = b.org_id and dos > v_start and dos <= v_end) then
    raise exception 'Upload claim data for the 90 days after % first', v_start;
  end if;
  select array_agg(distinct e.service_type) into v_focus from sample_encounters e
   where e.run_id = p_baseline_run and exists (select 1 from findings f where f.sample_encounter_id = e.id
                                                and f.status in ('qa_accepted','qa_edited') and f.direction in ('overcode','undercode'));
  insert into audit_runs (org_id, tier, status, period_start, period_end, sample_seed, sample_size_per_provider,
                          baseline_run_id, source_run_id, started_at)
  values (b.org_id, 2, 'awaiting_notes', v_start + 1, v_end, (floor(random() * 9e15))::bigint, b.sample_size_per_provider,
          p_baseline_run, b.source_run_id, now())
  returning id into v_run;
  v_n := public.create_sample(v_run, v_focus);
  if v_n = 0 then raise exception 'No encounters found in the re-audit period'; end if;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), b.org_id, 'start_reaudit', 'audit_runs', v_run);
  return v_run;
end $$;

create or replace function public.reaudit_comparison(p_run uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with cur as (select * from audit_runs where id = p_run),
  base as (select b.* from audit_runs b join cur on cur.baseline_run_id = b.id),
  den as (
    select r.id run_id, round(100.0 * count(d.id) / nullif(count(cl.id), 0), 2) denial_rate_pct,
           coalesce(sum(cl.charge) filter (where d.id is not null), 0) * 365.0 / greatest(r.period_end - r.period_start + 1, 1) denied_usd_annual
    from audit_runs r join claims c on c.org_id = r.org_id and c.dos between r.period_start and r.period_end
    join claim_lines cl on cl.claim_id = c.id left join denials d on d.claim_line_id = cl.id
    where r.id in (select id from cur union all select id from base) group by r.id),
  em as (
    select r.id run_id, c.provider_id,
           round(100.0 * count(*) filter (where cl.cpt in ('99214','99215')) / nullif(count(*), 0), 2) top2_pct
    from audit_runs r join claims c on c.org_id = r.org_id and c.dos between r.period_start and r.period_end
    join claim_lines cl on cl.claim_id = c.id and cl.cpt between '99212' and '99215'
    where r.id in (select id from cur union all select id from base) group by r.id, c.provider_id)
  select jsonb_build_object(
    'baseline_run_id', (select id from base), 'baseline_period', (select jsonb_build_array(period_start, period_end) from base),
    'reaudit_period', (select jsonb_build_array(period_start, period_end) from cur),
    'denial_rate_pct', jsonb_build_object('baseline', (select denial_rate_pct from den where run_id = (select id from base)),
                                          'reaudit', (select denial_rate_pct from den where run_id = p_run)),
    'denied_usd_annual', jsonb_build_object('baseline', (select round(denied_usd_annual, 2) from den where run_id = (select id from base)),
                                            'reaudit', (select round(denied_usd_annual, 2) from den where run_id = p_run)),
    'providers', (select coalesce(jsonb_agg(jsonb_build_object('provider', pr.full_name,
        'accuracy_pct', jsonb_build_object('baseline', bs.accuracy_pct, 'reaudit', cs.accuracy_pct),
        'overcode_pct', jsonb_build_object('baseline', bs.overcode_pct, 'reaudit', cs.overcode_pct),
        'undercode_pct', jsonb_build_object('baseline', bs.undercode_pct, 'reaudit', cs.undercode_pct),
        'em_top2_pct', jsonb_build_object('baseline', (select top2_pct from em where em.run_id = (select id from base) and em.provider_id = pr.id),
                                          'reaudit', (select top2_pct from em where em.run_id = p_run and em.provider_id = pr.id)),
        'undercoding_annual_usd', jsonb_build_object('baseline', bs.undercode_usd, 'reaudit', cs.undercode_usd),
        'dollars_recovered_est', greatest(0, coalesce(bs.undercode_usd, 0) - coalesce(cs.undercode_usd, 0)),
        'recurring_issues', (select count(*) from findings f where f.run_id = p_run and f.provider_id = pr.id
                             and coalesce((f.evidence->>'recurring_after_education')::boolean, false)))
        order by pr.full_name), '[]')
      from providers pr
      left join provider_scores bs on bs.run_id = (select id from base) and bs.provider_id = pr.id
      left join provider_scores cs on cs.run_id = p_run and cs.provider_id = pr.id
      where bs.provider_id is not null or cs.provider_id is not null))
$$;

-- ---------- permissions ------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array['create_chart_findings(uuid,uuid)','score_tier2(uuid)','tier2_payload(uuid)',
    'review_context(uuid)','reaudit_comparison(uuid)','create_sample(uuid,text[])','rate_for(uuid,uuid,text,text)',
    'require_reviewer(uuid)','can_manage_actions(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
  foreach f in array array['request_tier2(uuid,int)','mark_note_unavailable(uuid,boolean)','start_chart_review(uuid)',
    'qa_queue()','qa_encounter(uuid)','qa_decide(uuid,text,jsonb,text)','qa_add_finding(uuid,text,text,text,numeric,text,text,text)',
    'qa_complete_encounter(uuid)','qa_agreement_stats()','tier2_encounter_detail(uuid)',
    'save_action_item(uuid,uuid,uuid,text,text,text,date,text,text)',
    'log_education_session(uuid,text,date,text,text,uuid[])','start_reaudit(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
grant all on action_items, education_sessions to service_role;
