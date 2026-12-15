-- UNAPPLIED. Run forward only; undo is inert inside the final block comment.
BEGIN;
DO $journal$ BEGIN
  IF (SELECT count(*) FROM drizzle.__drizzle_migrations) <> 198 OR (SELECT max(created_at) FROM drizzle.__drizzle_migrations) IS DISTINCT FROM 1797510692601 THEN RAISE EXCEPTION 'STOP: apply 0197 first (198 journal rows)'; END IF;
END $journal$;

-- 0198: Tier 2 finding rules. Unsigned notes always get a deterministic finding, a claim line's dollars count once,
-- and an unsupported modifier 51 is information only. No table, policy, setting or plan change.
DO $preflight$ BEGIN
  IF md5(pg_get_functiondef('public.create_chart_findings(uuid, uuid)'::regprocedure)) IS DISTINCT FROM '7b0e0e863eb9bb70361a4390fb42ca78' THEN RAISE EXCEPTION 'STOP: create_chart_findings baseline changed'; END IF;
  IF md5(pg_get_functiondef('public.score_tier2(uuid)'::regprocedure)) IS DISTINCT FROM '50019394fe8f52ea57ce7b8f57a9474e' THEN RAISE EXCEPTION 'STOP: score_tier2 baseline changed'; END IF;
  IF EXISTS (SELECT 1 FROM public.fix_templates WHERE engine='chart_review' AND category='signature_missing') THEN RAISE EXCEPTION 'STOP: signature fix text already exists'; END IF;
END $preflight$;

INSERT INTO public.fix_templates(engine,category,text) VALUES('chart_review','signature_missing','Have the rendering provider sign and date the note, or add a dated attestation under your late-entry policy, and require provider sign-off in the EHR before a visit is billed.');

CREATE OR REPLACE FUNCTION public.create_chart_findings(p_encounter uuid, p_review uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  e record; c record; rv record; r jsonb; x jsonb; v_n int := 0; v_minconf numeric := get_setting('tier2.min_confidence', 0.7);
  v_var text; v_billed text; v_sup text; v_usd numeric; v_line record; v_dir finding_direction; v_sev severity;
  v_missing jsonb; v_attn boolean; v_chk jsonb; v_m51 boolean; v_dup boolean;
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
  -- deterministic provider-signature rule: the worker saves its result on every review row, valid or not
  select a.result->'_checks' into v_chk from ai_reviews a where a.sample_encounter_id = p_encounter order by a.created_at desc limit 1;
  if coalesce((v_chk->>'signature_missing')::boolean, false) then
    insert into findings (run_id, org_id, engine, category, title, detail, provider_id, sample_encounter_id, direction, severity,
                          dollar_impact, evidence, fix_recommendation)
    values (e.run_id, e.org_id, 'chart_review', 'signature_missing', 'Note not signed: no provider signature or attestation line found',
      'The note text has no provider signature or attestation line with a name or date. Patient and consent signatures and blank signature lines are not counted.',
      e.provider_id, p_encounter, 'compliance', 'high', 0,
      jsonb_build_object('rule', '9.5 provider signature (deterministic)', 'deterministic', true,
        'needs_human_attention', coalesce((select bool_or(cn.ocr_used) from chart_notes cn where cn.sample_encounter_id = p_encounter), false)),
      public.fix_for('chart_review', 'signature_missing'));
    v_n := v_n + 1;
  end if;
  select * into rv from ai_reviews where id = p_review;
  if rv is null or not coalesce(rv.valid, false) then
    insert into findings (run_id, org_id, engine, category, title, detail, provider_id, sample_encounter_id, direction, severity,
                          dollar_impact, evidence)
    values (e.run_id, e.org_id, 'chart_review', 'ai_unavailable', 'AI review unavailable - manual coder review',
      'The AI review failed or returned invalid output. A coder reviews this encounter manually.', e.provider_id, p_encounter,
      'info', 'low', 0, jsonb_build_object('rule', '18.2 AI unavailable', 'needs_human_attention', true));
    update sample_encounters set review_status = 'ai_failed' where id = p_encounter;
    return v_n + 1;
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
    -- modifier 51 never changes payment: information only
    v_m51 := coalesce(btrim(x->>'modifier', ' -') = '51', false);
    -- one claim line's dollars count once: the E/M or procedure finding on this line already carries them
    v_dup := v_line.id is not null and exists (select 1 from findings f where f.sample_encounter_id = p_encounter
               and f.engine = 'chart_review' and f.claim_line_id = v_line.id and f.category in ('em_level','procedure')
               and f.direction = 'overcode' and f.dollar_impact > 0);
    insert into findings (run_id, org_id, engine, category, title, detail, provider_id, claim_line_id, sample_encounter_id,
                          direction, severity, dollar_impact, evidence)
    values (e.run_id, e.org_id, 'chart_review', 'modifier', format('Modifier %s on %s not supported', x->>'modifier', x->>'cpt'),
      concat_ws(' ', x->>'reason', case when v_m51 then 'Modifier 51 does not change payment, so this is information only.'
                                        when v_dup then 'Dollars are counted once, on the E/M or procedure finding for this claim line.' end),
      e.provider_id, v_line.id, p_encounter,
      (case when v_m51 then 'info' else 'overcode' end)::finding_direction, (case when v_m51 then 'low' else 'high' end)::severity,
      case when v_m51 or v_dup then 0 else round(coalesce(nullif(v_line.paid, 0), rate_for(e.org_id, c.payer_id, x->>'cpt', c.pos)), 2) end,
      jsonb_build_object('rule', '9.5 modifier review', 'variance', case when v_m51 then 'match' else 'unsupported' end,
        'payment_neutral', v_m51, 'dollars_on_line_finding', v_dup, 'cpt', x->>'cpt', 'modifier', x->>'modifier',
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
end $function$;
ALTER FUNCTION public.create_chart_findings(uuid, uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.create_chart_findings(uuid, uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_chart_findings(uuid, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.score_tier2(p_run uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  run record; p record; v_pass numeric := get_setting('tier2.band_pass_pct', 95); v_imp numeric := get_setting('tier2.band_improve_pct', 85);
  v_days numeric; v_totals jsonb; v_lines int; v_over int; v_under int; v_enc int; v_vol numeric; v_us numeric; v_os numeric;
begin
  select * into run from audit_runs where id = p_run;
  v_days := greatest(run.period_end - run.period_start + 1, 1);
  delete from provider_scores where run_id = p_run;
  if run.baseline_run_id is not null then
    update findings f set severity = 'high', evidence = f.evidence || '{"recurring_after_education": true}'
    where f.run_id = p_run and f.engine = 'chart_review' and f.status in ('qa_accepted','qa_edited')
      and exists (select 1 from findings b where b.run_id = run.baseline_run_id and b.provider_id = f.provider_id
                  and b.category = f.category and b.status in ('qa_accepted','qa_edited'));
  end if;
  for p in select distinct provider_id from sample_encounters where run_id = p_run and provider_id is not null loop
    select count(*) + count(*) filter (where cl.modifiers && array['25','59','XE','XP','XS','XU'])
      into v_lines
    from sample_encounters e join claim_lines cl on cl.claim_id = e.claim_id
    where e.run_id = p_run and e.provider_id = p.provider_id;
    -- a claim line counts its dollars once per direction (largest accepted amount) and at most as many errors
    -- as it has checks: two on modifier 25/59/X lines, one otherwise; findings without a line stand alone
    select coalesce(sum(least(g.n, g.checks)) filter (where g.direction = 'overcode'), 0),
           coalesce(sum(least(g.n, g.checks)) filter (where g.direction = 'undercode'), 0),
           coalesce(sum(g.usd) filter (where g.direction = 'undercode'), 0),
           coalesce(sum(g.usd) filter (where g.direction = 'overcode'), 0)
      into v_over, v_under, v_us, v_os
    from (select f.direction, count(*) n, max(f.dollar_impact) usd,
                 coalesce(max(case when cl.modifiers && array['25','59','XE','XP','XS','XU'] then 2 else 1 end), 1) checks
          from findings f left join claim_lines cl on cl.id = f.claim_line_id
          where f.run_id = p_run and f.provider_id = p.provider_id and f.engine = 'chart_review'
            and f.status in ('qa_accepted','qa_edited') and f.category in ('em_level','procedure','modifier','note_unavailable')
          group by coalesce(f.claim_line_id, f.id), f.direction) g;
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
end $function$;
ALTER FUNCTION public.score_tier2(uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.score_tier2(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.score_tier2(uuid) TO service_role;

INSERT INTO drizzle.__drizzle_migrations(hash,created_at) VALUES ('27bac5cbdbc2e1481df55299cda988ce09cd85f849f67f95b47675c60b276e12', 1797597092601);
COMMIT;
SELECT count(*) AS journal_rows FROM drizzle.__drizzle_migrations;

/* UNDO: copy only the contents of this comment into a separate SQL-editor run.
BEGIN;
DO $undo_guard$ BEGIN
  IF (SELECT hash FROM drizzle.__drizzle_migrations ORDER BY created_at DESC LIMIT 1) IS DISTINCT FROM '27bac5cbdbc2e1481df55299cda988ce09cd85f849f67f95b47675c60b276e12' OR (SELECT count(*) FROM drizzle.__drizzle_migrations) <> 199 THEN RAISE EXCEPTION 'STOP: 0198 must be the latest migration'; END IF;
  IF md5(pg_get_functiondef('public.create_chart_findings(uuid, uuid)'::regprocedure)) IS DISTINCT FROM 'def16549038948d8df287d95450eb72a' THEN RAISE EXCEPTION 'STOP: create_chart_findings changed after 0198'; END IF;
  IF md5(pg_get_functiondef('public.score_tier2(uuid)'::regprocedure)) IS DISTINCT FROM '2dbd591e7dce2ca1561e541bb0faeed5' THEN RAISE EXCEPTION 'STOP: score_tier2 changed after 0198'; END IF;
END $undo_guard$;
CREATE OR REPLACE FUNCTION public.create_chart_findings(p_encounter uuid, p_review uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
end $function$;
ALTER FUNCTION public.create_chart_findings(uuid, uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.create_chart_findings(uuid, uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_chart_findings(uuid, uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.score_tier2(p_run uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  run record; p record; v_pass numeric := get_setting('tier2.band_pass_pct', 95); v_imp numeric := get_setting('tier2.band_improve_pct', 85);
  v_days numeric; v_totals jsonb; v_lines int; v_over int; v_under int; v_enc int; v_vol numeric; v_us numeric; v_os numeric;
begin
  select * into run from audit_runs where id = p_run;
  v_days := greatest(run.period_end - run.period_start + 1, 1);
  delete from provider_scores where run_id = p_run;
  if run.baseline_run_id is not null then
    update findings f set severity = 'high', evidence = f.evidence || '{"recurring_after_education": true}'
    where f.run_id = p_run and f.engine = 'chart_review' and f.status in ('qa_accepted','qa_edited')
      and exists (select 1 from findings b where b.run_id = run.baseline_run_id and b.provider_id = f.provider_id
                  and b.category = f.category and b.status in ('qa_accepted','qa_edited'));
  end if;
  for p in select distinct provider_id from sample_encounters where run_id = p_run and provider_id is not null loop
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
end $function$;
ALTER FUNCTION public.score_tier2(uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.score_tier2(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.score_tier2(uuid) TO service_role;
DELETE FROM public.fix_templates WHERE engine='chart_review' AND category='signature_missing' AND text='Have the rendering provider sign and date the note, or add a dated attestation under your late-entry policy, and require provider sign-off in the EHR before a visit is billed.';
DELETE FROM drizzle.__drizzle_migrations WHERE hash='27bac5cbdbc2e1481df55299cda988ce09cd85f849f67f95b47675c60b276e12' AND created_at=1797597092601;
COMMIT;
*/
