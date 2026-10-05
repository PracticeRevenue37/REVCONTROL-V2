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
create or replace function public.rate_for(p_org uuid, p_payer uuid, p_cpt text, p_pos text) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select fs.rate from fee_schedules fs where fs.org_id = p_org and fs.payer_id = p_payer and fs.cpt = p_cpt
       order by fs.modifier nulls first limit 1),
    (select case when p_pos in ('19','21','22','23','24','26','31','34','51','52','53','56','61') then m.facility_rate
                 else m.nonfacility_rate end from ref_mpfs m where m.cpt = p_cpt and m.modifier is null order by m.year desc limit 1),
    0)
$$;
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
    delete from sample_encounters where id in (
      select id from sample_encounters s join _pop p on p.claim_id = s.claim_id
      where s.run_id = p_run and s.provider_id = pr.provider_id
      order by s.pick_rank, p.rk offset least(v_n, pr.n));
    foreach v_type in array array['em_only', 'em_procedure'] loop
      select count(*) into v_have from sample_encounters where run_id = p_run and provider_id = pr.provider_id and service_type = v_type;
      v_need := 2 - v_have;
      while v_need > 0 loop
        select p.* into v_swap from _pop p where p.provider_id = pr.provider_id and p.service_type = v_type
          and not exists (select 1 from sample_encounters s where s.run_id = p_run and s.claim_id = p.claim_id)
          order by p.rk limit 1;
        exit when v_swap is null or v_swap.claim_id is null;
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