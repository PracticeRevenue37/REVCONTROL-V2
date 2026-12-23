-- UNAPPLIED. Run forward only; undo is inert inside the final block comment.
BEGIN;
DO $journal$ BEGIN
  IF (SELECT count(*) FROM drizzle.__drizzle_migrations) <> 208 OR (SELECT max(created_at) FROM drizzle.__drizzle_migrations) IS DISTINCT FROM 1798374692601 THEN RAISE EXCEPTION 'STOP: apply 0207 first (208 journal rows)'; END IF;
END $journal$;

-- 0208: Tier 2 buckets and same-source pricing (Willow Creek TEST run ca156e39 recomputed; no other run).
-- Replaces create_chart_findings, qa_decide, score_tier2 (now a wrapper over tier2_score_run) and tier2_payload.
-- Adds tier2_price, tier2_classify, tier2_score_run, tier2_cpt_family and a fix_for(text,text,text) overload.
-- Adds five provider_scores columns, three fix templates (wording for PM/Samad review), and a backup table
-- tier2_0208_backup (service role only) that holds the run's findings and scores before the recompute.
-- Rules: same-source pricing; signed difference; documentation gap and not-priced kept out of over and under;
-- no absolute values; diagnosis differences are information only. Nothing is applied by the agent.

DO $preflight$ BEGIN
  IF to_regprocedure('public.create_chart_findings(uuid,uuid)') IS NULL OR to_regprocedure('public.qa_decide(uuid,text,jsonb,text)') IS NULL
     OR to_regprocedure('public.score_tier2(uuid)') IS NULL OR to_regprocedure('public.tier2_payload(uuid)') IS NULL
     OR to_regprocedure('public.fix_for(text,text)') IS NULL THEN RAISE EXCEPTION 'STOP: Tier 2 functions missing'; END IF;
  IF to_regprocedure('public.tier2_classify(text,uuid,uuid,text,text,text,text,numeric,numeric,numeric,boolean)') IS NOT NULL
     OR to_regclass('public.tier2_0208_backup') IS NOT NULL THEN RAISE EXCEPTION 'STOP: 0208 already applied'; END IF;
  IF md5(replace((SELECT prosrc FROM pg_proc WHERE oid = 'public.create_chart_findings(uuid,uuid)'::regprocedure), E'\r', '')) IS DISTINCT FROM 'e89c23a4091dc06a9542bc5ea5ed1f56' THEN RAISE EXCEPTION 'STOP: create_chart_findings is not the 0198 body'; END IF;
  IF md5(replace((SELECT prosrc FROM pg_proc WHERE oid = 'public.qa_decide(uuid,text,jsonb,text)'::regprocedure), E'\r', '')) IS DISTINCT FROM '06209d5d17f3f8f588ce59b62d1fb0e4' THEN RAISE EXCEPTION 'STOP: qa_decide is not the 0010 body'; END IF;
  IF md5(replace((SELECT prosrc FROM pg_proc WHERE oid = 'public.score_tier2(uuid)'::regprocedure), E'\r', '')) IS DISTINCT FROM '7374872e470d18f3212d1c8bc5457064' THEN RAISE EXCEPTION 'STOP: score_tier2 is not the 0198 body'; END IF;
  IF md5(replace((SELECT prosrc FROM pg_proc WHERE oid = 'public.tier2_payload(uuid)'::regprocedure), E'\r', '')) IS DISTINCT FROM '1707d1e9c09c537191cd5b4eee1da4f8' THEN RAISE EXCEPTION 'STOP: tier2_payload is not the 0010 body'; END IF;
  IF md5(replace((SELECT prosrc FROM pg_proc WHERE oid = 'public.fix_for(text,text)'::regprocedure), E'\r', '')) IS DISTINCT FROM '475dbae01d71484ed648a1ffb5d03ab2' THEN RAISE EXCEPTION 'STOP: fix_for is not the 0007 body'; END IF;
  IF (SELECT count(*) FROM fix_templates WHERE engine = 'chart_review' AND (category LIKE 'procedure.%' OR category LIKE 'em_level.%')) <> 0 THEN RAISE EXCEPTION 'STOP: fix template keys already present'; END IF;
END $preflight$;
DO $grants_pre$
DECLARE r record;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('public.create_chart_findings(uuid,uuid)', false, false, true),
    ('public.qa_decide(uuid,text,jsonb,text)', false, true, true),
    ('public.score_tier2(uuid)', false, false, true),
    ('public.tier2_payload(uuid)', false, false, true),
    ('public.fix_for(text,text)', false, false, true),
    ('public.qa_record_decision(uuid,text,jsonb,text,text)', false, true, true)
  ) AS v(sig, anon_x, auth_x, svc_x) LOOP
    IF has_function_privilege('anon', r.sig::regprocedure, 'EXECUTE') IS DISTINCT FROM r.anon_x
       OR has_function_privilege('authenticated', r.sig::regprocedure, 'EXECUTE') IS DISTINCT FROM r.auth_x
       OR has_function_privilege('service_role', r.sig::regprocedure, 'EXECUTE') IS DISTINCT FROM r.svc_x
       OR EXISTS (SELECT 1 FROM pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                   WHERE p.oid = r.sig::regprocedure AND a.grantee = 0 AND a.privilege_type = 'EXECUTE')
    THEN RAISE EXCEPTION 'STOP: grants on % differ from the expected set', r.sig; END IF;
  END LOOP;
END $grants_pre$;



ALTER TABLE public.provider_scores ADD COLUMN IF NOT EXISTS same_fee_pct numeric;
ALTER TABLE public.provider_scores ADD COLUMN IF NOT EXISTS documentation_gap_pct numeric;
ALTER TABLE public.provider_scores ADD COLUMN IF NOT EXISTS not_priced_pct numeric;
ALTER TABLE public.provider_scores ADD COLUMN IF NOT EXISTS documentation_gap_sample_usd numeric;
ALTER TABLE public.provider_scores ADD COLUMN IF NOT EXISTS not_priced_lines integer;


CREATE TABLE IF NOT EXISTS public.tier2_0208_backup (
  id bigserial PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  run_id uuid NOT NULL,
  kind text NOT NULL,
  row_data jsonb NOT NULL
);
ALTER TABLE public.tier2_0208_backup ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.tier2_0208_backup FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.tier2_0208_backup TO service_role;

CREATE OR REPLACE FUNCTION public.create_chart_findings(p_encounter uuid, p_review uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  e record; c record; rv record; r jsonb; x jsonb; v_n int := 0; v_minconf numeric := get_setting('tier2.min_confidence', 0.7);
  v_var text; v_billed text; v_sup text; v_usd numeric; v_line record; v_dir finding_direction; v_sev severity;
  v_missing jsonb; v_attn boolean; v_chk jsonb; v_m51 boolean; v_dup boolean; v_cls jsonb; v_nb_mod boolean;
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
    v_nb_mod := v_var = 'unsupported' and exists (select 1 from jsonb_array_elements(coalesce(r->'modifier_review', '[]')) m
                where m->>'cpt' = v_billed and coalesce((m->>'supported')::boolean, true) = false);
    v_cls := public.tier2_classify('em', e.org_id, c.payer_id, c.pos, v_var, v_billed, v_sup, 1, 1, v_line.paid, v_nb_mod);
    v_usd := (v_cls->>'usd')::numeric;
    v_attn := coalesce((x->>'confidence')::numeric, 0) < v_minconf or coalesce((r->>'needs_human_attention')::boolean, false)
              or v_missing ? 'em_review';
    insert into findings (run_id, org_id, engine, category, title, detail, provider_id, claim_line_id, sample_encounter_id,
                          direction, severity, dollar_impact, evidence, fix_recommendation)
    values (e.run_id, e.org_id, 'chart_review', 'em_level',
      case when v_var = 'missing_code' then format('E/M %s documented but not billed', v_sup)
           when v_cls->>'bucket' = 'undercode' then format('E/M billed %s, documentation supports %s', v_billed, coalesce(nullif(btrim(v_sup), ''), 'a different level'))
           when v_var = 'unsupported' then format('E/M %s not supported by the note', v_billed)
           else format('E/M billed %s, documentation supports %s', v_billed, coalesce(v_sup, 'a different level')) end,
      x->>'rationale', e.provider_id, v_line.id, p_encounter,
      (v_cls->>'direction')::finding_direction,
      (case when v_cls->>'bucket' = 'undercode' then 'low' when v_var = 'unsupported' then 'high' else 'medium' end)::severity, round(v_usd, 2),
      jsonb_build_object('rule', '9.5 E/M review', 'variance', v_var, 'billed', v_billed, 'supported', v_sup,
        'bucket', v_cls->>'bucket', 'price_source', v_cls->>'price_source', 'billed_rate', v_cls->'billed_rate',
        'supported_rate', v_cls->'supported_rate', 'not_billable', v_nb_mod,
        'method', x->>'method_used', 'mdm', x->'mdm', 'time_minutes', x->'time_documented_minutes',
        'confidence', x->'confidence', 'quotes', (select coalesce(jsonb_agg(q), '[]') from (
            select x->'mdm'->'problems'->>'evidence' q union all select x->'mdm'->'data'->>'evidence'
            union all select x->'mdm'->'risk'->>'evidence') qq where q is not null and q <> ''),
        'evidence_found', not (v_missing ? 'em_review'), 'needs_human_attention', v_attn, 'ai_review_id', p_review), public.fix_for('chart_review', 'em_level', coalesce(nullif(nullif(lower(btrim(v_sup)), 'undetermined'), ''), v_billed)));
    v_n := v_n + 1;
  end if;
  for x in select * from jsonb_array_elements(coalesce(r->'procedure_review', '[]')) loop
    continue when coalesce(x->>'variance', 'match') = 'match';
    v_var := x->>'variance'; v_billed := x->>'billed_cpt'; v_sup := x->>'supported_cpt';
    select * into v_line from claim_lines where claim_id = c.id and cpt = v_billed limit 1;
    v_cls := public.tier2_classify('procedure', e.org_id, c.payer_id, c.pos, v_var, v_billed, v_sup,
      coalesce((x->>'units_billed')::numeric, 1), coalesce((x->>'units_supported')::numeric, 1), v_line.paid, false);
    v_usd := (v_cls->>'usd')::numeric;
    insert into findings (run_id, org_id, engine, category, title, detail, provider_id, claim_line_id, sample_encounter_id,
                          direction, severity, dollar_impact, evidence, fix_recommendation)
    values (e.run_id, e.org_id, 'chart_review', 'procedure',
      case when v_var = 'missing_code' then format('Procedure %s documented but not billed', v_sup)
           when v_cls->>'bucket' = 'undercode' then format('Procedure billed %s, documentation supports %s', v_billed, coalesce(nullif(btrim(v_sup), ''), '-'))
           when v_var = 'unsupported' then format('Procedure %s not supported by the note', v_billed)
           else format('Procedure billed %s x%s, supported %s x%s', v_billed, coalesce(x->>'units_billed', '1'),
                       coalesce(v_sup, '-'), coalesce(x->>'units_supported', '-')) end,
      x->>'rationale', e.provider_id, v_line.id, p_encounter,
      (v_cls->>'direction')::finding_direction,
      (case when v_cls->>'bucket' = 'undercode' then 'low' when v_var = 'unsupported' then 'high' else 'medium' end)::severity, round(v_usd, 2),
      jsonb_build_object('rule', '9.5 procedure review', 'variance', v_var, 'billed', v_billed, 'supported', v_sup,
        'bucket', v_cls->>'bucket', 'price_source', v_cls->>'price_source', 'billed_rate', v_cls->'billed_rate',
        'supported_rate', v_cls->'supported_rate',
        'units_billed', x->'units_billed', 'units_supported', x->'units_supported', 'confidence', x->'confidence',
        'quotes', jsonb_build_array(x->>'evidence'), 'evidence_found', not (v_missing ? ('procedure:' || v_billed)),
        'needs_human_attention', coalesce((x->>'confidence')::numeric, 0) < v_minconf or v_missing ? ('procedure:' || v_billed),
        'ai_review_id', p_review), public.fix_for('chart_review', 'procedure', coalesce(nullif(nullif(lower(btrim(v_sup)), 'undetermined'), ''), v_billed)));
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
               and f.direction in ('overcode','undercode') and f.dollar_impact > 0);
    insert into findings (run_id, org_id, engine, category, title, detail, provider_id, claim_line_id, sample_encounter_id,
                          direction, severity, dollar_impact, evidence)
    values (e.run_id, e.org_id, 'chart_review', 'modifier', format('Modifier %s on %s not supported', x->>'modifier', x->>'cpt'),
      concat_ws(' ', x->>'reason', case when v_m51 then 'Modifier 51 does not change payment, so this is information only.' else 'Documentation gap: at risk if audited.' end,
                                        case when v_dup then 'Dollars are counted once, on the E/M or procedure finding for this claim line.' end),
      e.provider_id, v_line.id, p_encounter,
      (case when v_m51 then 'info' else 'compliance' end)::finding_direction, (case when v_m51 then 'low' else 'high' end)::severity,
      case when v_m51 or v_dup then 0 else round(coalesce(v_line.paid, rate_for(e.org_id, c.payer_id, x->>'cpt', c.pos)), 2) end,
      jsonb_build_object('rule', '9.5 modifier review', 'variance', case when v_m51 then 'match' else 'unsupported' end,
        'bucket', case when v_m51 then 'info' else 'documentation_gap' end,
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
      jsonb_build_object('rule', '9.5 diagnosis review',
        'variance', case when upper(replace(btrim(x->>'billed_icd10'), '.', '')) = upper(replace(btrim(coalesce(x->>'suggested_icd10', x->>'billed_icd10')), '.', '')) then 'match' else 'different' end,
        'bucket', 'diagnosis_info', 'billed', x->>'billed_icd10',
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
  update findings set fix_recommendation = public.fix_for('chart_review', category) where sample_encounter_id = p_encounter and fix_recommendation is null;
  update sample_encounters set review_status = 'ai_done' where id = p_encounter;
  return v_n;
end $function$;

create or replace function public.qa_decide(p_finding uuid, p_decision text, p_edited jsonb default null, p_reason text default null)
returns text language plpgsql security definer set search_path = public as $$
declare
  f record; v_needs_second boolean; v_first record; v_status text; v_usd numeric; c record; e record; v_var text; v_cls jsonb;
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
    v_cls := case when f.category in ('em_level','procedure') then public.tier2_classify(
      case when f.category = 'procedure' then 'procedure' else 'em' end, f.org_id, c.payer_id, c.pos, v_var,
      f.evidence->>'billed', coalesce(p_edited->>'supported', f.evidence->>'supported'),
      coalesce((f.evidence->>'units_billed')::numeric, 1), coalesce((f.evidence->>'units_supported')::numeric, 1),
      (select cl.paid from claim_lines cl where cl.id = f.claim_line_id),
      coalesce((f.evidence->>'not_billable')::boolean, false)) end;
    v_usd := coalesce((p_edited->>'dollar_impact')::numeric, (v_cls->>'usd')::numeric, f.dollar_impact);
    update findings set
      detail = coalesce(p_edited->>'rationale', detail),
      direction = coalesce((v_cls->>'direction')::finding_direction, direction),
      dollar_impact = round(v_usd, 2),
      title = case when p_edited ? 'supported' then title || ' (coder: ' || (p_edited->>'supported') || ')' else title end,
      evidence = (evidence - 'second_review_pending') || jsonb_build_object('coder_edit', p_edited, 'variance', v_var)
      || case when v_cls is null then '{}'::jsonb else jsonb_build_object('bucket', v_cls->>'bucket', 'price_source', v_cls->>'price_source', 'billed_rate', v_cls->'billed_rate', 'supported_rate', v_cls->'supported_rate') end
    where id = p_finding;
  else
    update findings set evidence = evidence - 'second_review_pending' where id = p_finding;
  end if;
  update findings set status = v_status where id = p_finding;
  insert into audit_log (actor_id, org_id, action, entity, entity_id) values (auth.uid(), f.org_id, 'update_finding', 'findings', p_finding);
  return v_status;
end $$;


CREATE OR REPLACE FUNCTION public.tier2_cpt_family(p_cpt text) RETURNS text
LANGUAGE plpgsql IMMUTABLE AS $fn$
BEGIN
  IF p_cpt ~ '^9920[2-5]$' OR p_cpt ~ '^9921[1-5]$' THEN RETURN 'em'; END IF;
  IF p_cpt ~ '^[0-9]{5}$' THEN
    IF p_cpt::int BETWEEN 11400 AND 11646 THEN RETURN 'excision'; END IF;
    IF p_cpt::int BETWEEN 12001 AND 13160 THEN RETURN 'repair'; END IF;
  END IF;
  RETURN NULL;
END
$fn$;
REVOKE ALL ON FUNCTION public.tier2_cpt_family(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tier2_cpt_family(text) TO service_role;

CREATE OR REPLACE FUNCTION public.fix_for(p_engine text, p_category text, p_cpt text) RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $fn$
DECLARE v_text text;
BEGIN
  -- Template by CPT family first (category key "<category>.<family>"), then the general template for the category.
  SELECT ft.text INTO v_text FROM fix_templates ft
   WHERE ft.engine = p_engine AND ft.category = p_category || '.' || coalesce(public.tier2_cpt_family(p_cpt), '-');
  IF v_text IS NOT NULL THEN RETURN v_text; END IF;
  RETURN public.fix_for(p_engine, p_category);
END
$fn$;
REVOKE ALL ON FUNCTION public.fix_for(text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fix_for(text, text, text) TO service_role;

CREATE OR REPLACE FUNCTION public.tier2_price(p_org uuid, p_payer uuid, p_pos text, p_billed text, p_supported text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $fn$
DECLARE
  v_codes text[] := array_remove(array[p_billed, p_supported], null);
  v_n int := coalesce(array_length(array_remove(array[p_billed, p_supported], null), 1), 0);
  v_payer_n int; v_src text := 'mpfs'; v_br numeric; v_sr numeric;
  v_fac boolean := coalesce(p_pos, '') IN ('19','21','22','23','24','26','31','34','51','52','53','56','61');
BEGIN
  -- Same source for both codes: the payer schedule only when it has every code, otherwise MPFS for both.
  SELECT count(DISTINCT fs.cpt) INTO v_payer_n FROM fee_schedules fs
   WHERE fs.org_id = p_org AND fs.payer_id = p_payer AND fs.modifier IS NULL AND fs.rate IS NOT NULL AND fs.cpt = ANY(v_codes);
  IF v_n > 0 AND v_payer_n = v_n THEN v_src := 'payer'; END IF;
  IF v_src = 'payer' THEN
    SELECT fs.rate INTO v_br FROM fee_schedules fs WHERE fs.org_id = p_org AND fs.payer_id = p_payer
       AND fs.cpt = p_billed AND fs.modifier IS NULL AND fs.rate IS NOT NULL ORDER BY fs.modifier NULLS FIRST LIMIT 1;
    SELECT fs.rate INTO v_sr FROM fee_schedules fs WHERE fs.org_id = p_org AND fs.payer_id = p_payer
       AND fs.cpt = p_supported AND fs.modifier IS NULL AND fs.rate IS NOT NULL ORDER BY fs.modifier NULLS FIRST LIMIT 1;
  ELSE
    IF p_billed IS NOT NULL THEN
      SELECT CASE WHEN v_fac THEN m.facility_rate ELSE m.nonfacility_rate END INTO v_br FROM ref_mpfs m
       WHERE m.cpt = p_billed AND m.modifier IS NULL ORDER BY m.year DESC LIMIT 1;
    END IF;
    IF p_supported IS NOT NULL THEN
      SELECT CASE WHEN v_fac THEN m.facility_rate ELSE m.nonfacility_rate END INTO v_sr FROM ref_mpfs m
       WHERE m.cpt = p_supported AND m.modifier IS NULL ORDER BY m.year DESC LIMIT 1;
    END IF;
  END IF;
  RETURN jsonb_build_object('source', v_src, 'billed_rate', v_br, 'supported_rate', v_sr);
END
$fn$;
REVOKE ALL ON FUNCTION public.tier2_price(uuid, uuid, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tier2_price(uuid, uuid, text, text, text) TO service_role;

CREATE OR REPLACE FUNCTION public.tier2_classify(p_kind text, p_org uuid, p_payer uuid, p_pos text, p_variance text,
  p_billed text, p_supported text, p_units_billed numeric, p_units_supported numeric, p_paid numeric, p_not_billable boolean)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $fn$
DECLARE
  v text := lower(coalesce(p_variance, ''));
  s text := upper(btrim(coalesce(p_supported, '')));
  v_und boolean := s IN ('', 'UNDETERMINED');
  ub numeric := coalesce(nullif(p_units_billed, 0), 1);
  us numeric := coalesce(nullif(p_units_supported, 0), 1);
  v_full numeric; v_full_src text; pr jsonb; br numeric; sr numeric; diff numeric;
BEGIN
  -- Service not billable (see the rule in the plan): the full amount, from the claim line's paid amount.
  IF v = 'unsupported' AND v_und AND coalesce(p_not_billable, false) OR v_und OR (v = 'unsupported' AND s = upper(btrim(coalesce(p_billed, '')))) THEN
    IF p_paid IS NOT NULL THEN
      v_full := p_paid; v_full_src := 'paid';
    ELSE
      pr := public.tier2_price(p_org, p_payer, p_pos, p_billed, null);
      v_full := coalesce((pr->>'billed_rate')::numeric, 0) * ub; v_full_src := 'mpfs';
    END IF;
    IF v = 'unsupported' AND v_und AND coalesce(p_not_billable, false) THEN
      RETURN jsonb_build_object('bucket', 'overcode_not_billable', 'direction', 'overcode', 'usd', round(v_full, 2), 'price_source', v_full_src);
    END IF;
    -- No usable supported code: documentation gap, shown as billed value at risk if audited (never counted as over or under).
    RETURN jsonb_build_object('bucket', 'documentation_gap', 'direction', 'compliance', 'usd', round(v_full, 2), 'price_source', v_full_src);
  END IF;

  -- Known supported code: the signed difference of two rates from the same source at the claim's POS.
  pr := public.tier2_price(p_org, p_payer, p_pos, CASE WHEN v = 'missing_code' THEN NULL ELSE p_billed END, p_supported);
  br := CASE WHEN v = 'missing_code' THEN 0 ELSE (pr->>'billed_rate')::numeric END;
  sr := (pr->>'supported_rate')::numeric;
  IF br IS NULL OR sr IS NULL THEN
    RETURN jsonb_build_object('bucket', 'not_priced', 'direction', 'info', 'usd', 0, 'price_source', pr->>'source',
      'billed_rate', br, 'supported_rate', sr);
  END IF;
  diff := sr * us - br * ub;
  IF diff > 0 THEN
    RETURN jsonb_build_object('bucket', 'undercode', 'direction', 'undercode', 'usd', round(diff, 2), 'price_source', pr->>'source', 'billed_rate', br, 'supported_rate', sr);
  ELSIF diff < 0 THEN
    RETURN jsonb_build_object('bucket', 'overcode_lower', 'direction', 'overcode', 'usd', round(-diff, 2), 'price_source', pr->>'source', 'billed_rate', br, 'supported_rate', sr);
  END IF;
  RETURN jsonb_build_object('bucket', 'same_fee', 'direction', 'info', 'usd', 0, 'price_source', pr->>'source', 'billed_rate', br, 'supported_rate', sr);
END
$fn$;
REVOKE ALL ON FUNCTION public.tier2_classify(text, uuid, uuid, text, text, text, text, numeric, numeric, numeric, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tier2_classify(text, uuid, uuid, text, text, text, text, numeric, numeric, numeric, boolean) TO service_role;


CREATE OR REPLACE FUNCTION public.tier2_score_run(p_run uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
declare
  run record; p record; v_pass numeric := get_setting('tier2.band_pass_pct', 95); v_imp numeric := get_setting('tier2.band_improve_pct', 85);
  v_days numeric; v_totals jsonb; v_lines int; v_err int; v_enc int; v_vol numeric;
  v_over int; v_under int; v_same int; v_doc int; v_nopr int; v_us numeric; v_os numeric; v_ds numeric;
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
    -- Per claim line and bucket: at most as many errors as the line has checks (two on modifier 25/59/X lines, one otherwise),
    -- and the largest amount once. Findings without a line stand alone.
    select
      coalesce(sum(least(g.n, g.checks)) filter (where g.bucket in ('overcode_lower','overcode_not_billable')), 0),
      coalesce(sum(least(g.n, g.checks)) filter (where g.bucket = 'undercode'), 0),
      coalesce(sum(least(g.n, g.checks)) filter (where g.bucket = 'same_fee'), 0),
      coalesce(sum(least(g.n, g.checks)) filter (where g.bucket = 'documentation_gap'), 0),
      coalesce(sum(least(g.n, g.checks)) filter (where g.bucket = 'not_priced'), 0),
      coalesce(sum(g.usd) filter (where g.bucket = 'undercode'), 0),
      coalesce(sum(g.usd) filter (where g.bucket in ('overcode_lower','overcode_not_billable')), 0),
      coalesce(sum(g.usd) filter (where g.bucket = 'documentation_gap'), 0)
      into v_over, v_under, v_same, v_doc, v_nopr, v_us, v_os, v_ds
    from (select case when f.evidence ? 'bucket' then f.evidence->>'bucket'
                      else case f.direction::text when 'undercode' then 'undercode' when 'overcode' then 'overcode_lower'
                                                   when 'compliance' then 'documentation_gap' else 'info' end end as bucket,
                 count(*) n, max(f.dollar_impact) usd,
                 coalesce(max(case when cl.modifiers && array['25','59','XE','XP','XS','XU'] then 2 else 1 end), 1) checks
          from findings f left join claim_lines cl on cl.id = f.claim_line_id
          where f.run_id = p_run and f.provider_id = p.provider_id and f.engine = 'chart_review'
            and f.status in ('qa_accepted','qa_edited') and f.category in ('em_level','procedure','modifier','note_unavailable')
          group by coalesce(f.claim_line_id, f.id), 1) g
    where g.bucket <> 'info';
    v_err := v_over + v_under + v_same + v_doc + v_nopr;
    v_lines := greatest(v_lines, v_err, 1);
    select count(*) into v_enc from sample_encounters where run_id = p_run and provider_id = p.provider_id;
    select count(*) * 365.0 / v_days into v_vol from claims
     where org_id = run.org_id and provider_id = p.provider_id and dos between run.period_start and run.period_end;
    insert into provider_scores (run_id, provider_id, org_id, lines_reviewed, encounters_reviewed, accuracy_pct, overcode_pct,
                                 undercode_pct, undercode_sample_usd, overcode_sample_usd, undercode_usd, overcode_risk_usd, band,
                                 same_fee_pct, documentation_gap_pct, not_priced_pct, documentation_gap_sample_usd, not_priced_lines)
    values (p_run, p.provider_id, run.org_id, v_lines, v_enc,
      round(100.0 * (v_lines - v_err) / v_lines, 2), round(100.0 * v_over / v_lines, 2), round(100.0 * v_under / v_lines, 2),
      round(v_us, 2), round(v_os, 2),
      round(v_us / greatest(v_enc, 1) * v_vol, 2), round(v_os / greatest(v_enc, 1) * v_vol, 2),
      case when 100.0 * (v_lines - v_err) / v_lines >= v_pass then 'Pass'
           when 100.0 * (v_lines - v_err) / v_lines >= v_imp then 'Needs improvement'
           else 'Focused review recommended' end,
      round(100.0 * v_same / v_lines, 2), round(100.0 * v_doc / v_lines, 2), round(100.0 * v_nopr / v_lines, 2),
      round(v_ds, 2), v_nopr);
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
    'documentation_gap_sample_usd', coalesce(sum(documentation_gap_sample_usd), 0), 'not_priced_lines', coalesce(sum(not_priced_lines), 0),
    'headline_usd', coalesce(sum(undercode_usd), 0),
    'compliance_items', (select jsonb_build_object('critical', count(*) filter (where severity = 'critical'),
        'high', count(*) filter (where severity = 'high'), 'medium', count(*) filter (where severity = 'medium'),
        'low', count(*) filter (where severity = 'low'))
        from findings where run_id = p_run and direction in ('overcode','compliance') and status in ('qa_accepted','qa_edited')),
    'label', 'Projected annual undercoding (illustrative, not a statistically valid extrapolation)')
  into v_totals from provider_scores where run_id = p_run;
  return v_totals;
end $function$;
REVOKE ALL ON FUNCTION public.tier2_score_run(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tier2_score_run(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.score_tier2(p_run uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
declare v_totals jsonb;
begin
  v_totals := public.tier2_score_run(p_run);
  update audit_runs set status = 'scoring', totals = coalesce(totals, '{}') || v_totals where id = p_run;
  return v_totals;
end $function$;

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
        'label', 'Potential exposure identified by screening. This is not an overpayment determination.'),
      'documentation_gap', jsonb_build_object('at_risk_sample_usd', t->'documentation_gap_sample_usd',
        'label', 'Documentation gap: not counted as overcoding or undercoding. Billed value at risk if audited.'),
      'not_priced', jsonb_build_object('lines', t->'not_priced_lines',
        'label', 'Fee missing: not priced. This is a pricing data gap, not a provider documentation finding.')),
    'kpis', '[]'::jsonb,
    'scorecards', (select coalesce(jsonb_agg(jsonb_build_object('provider_id', pr.id, 'name', pr.full_name,
        'specialty', pr.specialty, 'encounters_reviewed', s.encounters_reviewed, 'lines_reviewed', s.lines_reviewed,
        'accuracy_pct', s.accuracy_pct, 'band', s.band, 'overcode_pct', s.overcode_pct, 'undercode_pct', s.undercode_pct,
        'same_fee_pct', s.same_fee_pct, 'documentation_gap_pct', s.documentation_gap_pct, 'not_priced_pct', s.not_priced_pct,
        'documentation_gap_at_risk_usd', s.documentation_gap_sample_usd,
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
                        and f.provider_id = pr.id and f.status in ('qa_accepted','qa_edited') and (f.direction in ('overcode','undercode') or f.evidence->>'bucket' = 'documentation_gap')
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


INSERT INTO fix_templates (engine, category, text) VALUES
 ('chart_review', 'procedure.repair', 'Document the repair site, the length of the repair in centimetres, and the layers closed (simple, intermediate or complex), so the coded repair is supported.'),
 ('chart_review', 'procedure.excision', 'Document the lesion size, the excised margins, the depth of the excision and the closure, so the coded excision is supported.'),
 ('chart_review', 'em_level.em', 'Document the problems addressed, the data reviewed and the risk of management (or total time), so the E/M level is supported.')
ON CONFLICT (engine, category) DO NOTHING;


DO $recompute$
DECLARE
  v_run uuid := 'ca156e39-0521-4008-a27a-b92f8334924d';
  f record; v_cls jsonb; v_usd numeric; v_nb boolean; v_var text; v_sup text; v_billed text;
  v_m51 boolean; v_dup boolean; v_pr jsonb; v_m_usd numeric; v_totals jsonb;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM audit_runs r JOIN organizations o ON o.id = r.org_id
                  WHERE r.id = v_run AND r.tier = 2 AND r.status = 'complete' AND o.is_test) THEN
    RAISE EXCEPTION 'STOP: run ca156e39 is not a Tier 2 test run waiting in QA';
  END IF;
  INSERT INTO public.tier2_0208_backup (run_id, kind, row_data)
    SELECT v_run, 'finding', to_jsonb(fi) FROM findings fi WHERE fi.run_id = v_run AND fi.engine = 'chart_review';
  INSERT INTO public.tier2_0208_backup (run_id, kind, row_data)
    SELECT v_run, 'provider_score', to_jsonb(ps) FROM provider_scores ps WHERE ps.run_id = v_run;
  INSERT INTO public.tier2_0208_backup (run_id, kind, row_data)
    SELECT v_run, 'run_totals', jsonb_build_object('totals', au.totals) FROM audit_runs au WHERE au.id = v_run;

  -- E/M and procedure findings: the same classifier as create_chart_findings. A coder's typed dollar amount is kept.
  FOR f IN
    SELECT fi.id, fi.org_id, fi.category, fi.claim_line_id, fi.evidence, fi.dollar_impact, c.payer_id, c.pos, cl.paid
      FROM findings fi
      JOIN sample_encounters se ON se.id = fi.sample_encounter_id
      JOIN claims c ON c.id = se.claim_id
      LEFT JOIN claim_lines cl ON cl.id = fi.claim_line_id
     WHERE fi.run_id = v_run AND fi.engine = 'chart_review' AND fi.category IN ('em_level','procedure') AND fi.status <> 'qa_rejected'
  LOOP
    v_var := coalesce(f.evidence->'coder_edit'->>'variance', f.evidence->>'variance');
    v_sup := coalesce(f.evidence->'coder_edit'->>'supported', f.evidence->>'supported');
    v_billed := f.evidence->>'billed';
    v_nb := f.category = 'em_level' AND v_var = 'unsupported' AND EXISTS (
      SELECT 1 FROM findings m WHERE m.run_id = v_run AND m.category = 'modifier' AND m.status <> 'qa_rejected'
         AND m.claim_line_id = f.claim_line_id AND m.evidence->>'variance' = 'unsupported');
    v_cls := public.tier2_classify(CASE WHEN f.category = 'procedure' THEN 'procedure' ELSE 'em' END, f.org_id, f.payer_id, f.pos,
      v_var, v_billed, v_sup, coalesce((f.evidence->>'units_billed')::numeric, 1), coalesce((f.evidence->>'units_supported')::numeric, 1),
      f.paid, v_nb);
    v_usd := CASE WHEN f.evidence->'coder_edit' ? 'dollar_impact' THEN f.dollar_impact ELSE (v_cls->>'usd')::numeric END;
    UPDATE findings SET direction = (v_cls->>'direction')::finding_direction, dollar_impact = round(v_usd, 2),
        title = CASE WHEN v_var IN ('unsupported','undercode') AND v_cls->>'bucket' = 'undercode' AND f.category = 'procedure'
                     THEN format('Procedure billed %s, documentation supports %s', v_billed, coalesce(nullif(btrim(v_sup), ''), '-'))
                     WHEN v_var IN ('unsupported','undercode') AND v_cls->>'bucket' = 'undercode'
                     THEN format('E/M billed %s, documentation supports %s', v_billed, coalesce(nullif(btrim(v_sup), ''), 'a different level'))
                     ELSE title END,
        severity = CASE WHEN v_var IN ('unsupported','undercode') AND v_cls->>'bucket' = 'undercode' THEN 'low'::severity ELSE severity END,
        fix_recommendation = public.fix_for('chart_review', f.category, coalesce(nullif(nullif(lower(btrim(v_sup)), 'undetermined'), ''), v_billed)),
        evidence = evidence || jsonb_build_object('bucket', v_cls->>'bucket', 'price_source', v_cls->>'price_source',
          'billed_rate', v_cls->'billed_rate', 'supported_rate', v_cls->'supported_rate', 'not_billable', v_nb,
          'recomputed_by', '0208')
     WHERE id = f.id;
  END LOOP;

  -- Modifier findings: a line's dollars count once (after the E/M and procedure rows above are recomputed).
  FOR f IN
    SELECT fi.id, fi.org_id, fi.claim_line_id, fi.evidence, c.payer_id, c.pos, cl.paid
      FROM findings fi
      JOIN sample_encounters se ON se.id = fi.sample_encounter_id
      JOIN claims c ON c.id = se.claim_id
      LEFT JOIN claim_lines cl ON cl.id = fi.claim_line_id
     WHERE fi.run_id = v_run AND fi.engine = 'chart_review' AND fi.category = 'modifier' AND fi.status <> 'qa_rejected'
  LOOP
    v_m51 := coalesce((f.evidence->>'payment_neutral')::boolean, false);
    v_dup := EXISTS (SELECT 1 FROM findings d WHERE d.run_id = v_run AND d.engine = 'chart_review' AND d.claim_line_id = f.claim_line_id
               AND d.category IN ('em_level','procedure') AND d.direction IN ('overcode','undercode') AND d.dollar_impact > 0
               AND d.status <> 'qa_rejected');
    IF v_m51 THEN
      v_m_usd := 0;
    ELSIF v_dup THEN
      v_m_usd := 0;
    ELSE
      v_pr := public.tier2_price(f.org_id, f.payer_id, f.pos, f.evidence->>'cpt', null);
      v_m_usd := round(coalesce(f.paid, (v_pr->>'billed_rate')::numeric, 0), 2);
    END IF;
    UPDATE findings SET direction = CASE WHEN v_m51 THEN 'info'::finding_direction ELSE 'compliance'::finding_direction END,
        dollar_impact = v_m_usd,
        detail = CASE WHEN v_m51 OR position('Documentation gap: at risk' in coalesce(detail, '')) > 0 THEN detail
                      ELSE concat_ws(' ', nullif(detail, ''), 'Documentation gap: at risk if audited.') END,
        evidence = evidence || jsonb_build_object('bucket', CASE WHEN v_m51 THEN 'info' ELSE 'documentation_gap' END,
          'dollars_on_line_finding', v_dup, 'recomputed_by', '0208')
     WHERE id = f.id;
  END LOOP;

  v_totals := public.tier2_score_run(v_run);
  UPDATE audit_runs SET totals = coalesce(totals, '{}') || v_totals WHERE id = v_run;
END
$recompute$;

DO $grants_post$
DECLARE r record;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('public.create_chart_findings(uuid,uuid)', false, false, true),
    ('public.qa_decide(uuid,text,jsonb,text)', false, true, true),
    ('public.score_tier2(uuid)', false, false, true),
    ('public.tier2_payload(uuid)', false, false, true),
    ('public.fix_for(text,text)', false, false, true),
    ('public.qa_record_decision(uuid,text,jsonb,text,text)', false, true, true),
    ('public.tier2_cpt_family(text)', false, false, true),
    ('public.fix_for(text,text,text)', false, false, true),
    ('public.tier2_price(uuid,uuid,text,text,text)', false, false, true),
    ('public.tier2_classify(text,uuid,uuid,text,text,text,text,numeric,numeric,numeric,boolean)', false, false, true),
    ('public.tier2_score_run(uuid)', false, false, true)
  ) AS v(sig, anon_x, auth_x, svc_x) LOOP
    IF has_function_privilege('anon', r.sig::regprocedure, 'EXECUTE') IS DISTINCT FROM r.anon_x
       OR has_function_privilege('authenticated', r.sig::regprocedure, 'EXECUTE') IS DISTINCT FROM r.auth_x
       OR has_function_privilege('service_role', r.sig::regprocedure, 'EXECUTE') IS DISTINCT FROM r.svc_x
       OR EXISTS (SELECT 1 FROM pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                   WHERE p.oid = r.sig::regprocedure AND a.grantee = 0 AND a.privilege_type = 'EXECUTE')
    THEN RAISE EXCEPTION 'STOP: grants on % differ from the expected set', r.sig; END IF;
  END LOOP;
END $grants_post$;
DO $post_tables$ BEGIN
  IF has_table_privilege('anon', 'public.tier2_0208_backup', 'SELECT') OR has_table_privilege('authenticated', 'public.tier2_0208_backup', 'SELECT')
     OR has_table_privilege('anon', 'public.tier2_0208_backup', 'INSERT') OR has_table_privilege('authenticated', 'public.tier2_0208_backup', 'INSERT')
  THEN RAISE EXCEPTION 'STOP: tier2_0208_backup is readable or writable by anon or authenticated'; END IF;
END $post_tables$;

INSERT INTO drizzle.__drizzle_migrations(hash,created_at) VALUES ('765090ec66d836bc89564abaf19621ea84d18026881cafb14d749e33a9fd9cf1', 1798461092601);
COMMIT;
SELECT count(*) AS journal_rows FROM drizzle.__drizzle_migrations;

/* UNDO: copy only the contents of this comment into a separate SQL-editor run.
BEGIN;
DO $undo_guard$ BEGIN
  IF (SELECT hash FROM drizzle.__drizzle_migrations ORDER BY created_at DESC LIMIT 1) IS DISTINCT FROM '765090ec66d836bc89564abaf19621ea84d18026881cafb14d749e33a9fd9cf1' OR (SELECT count(*) FROM drizzle.__drizzle_migrations) <> 209 THEN RAISE EXCEPTION 'STOP: 0208 must be the latest migration'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.tier2_0208_backup WHERE kind = 'finding' AND run_id = 'ca156e39-0521-4008-a27a-b92f8334924d') THEN RAISE EXCEPTION 'STOP: no 0208 backup for run ca156e39; restore from the backup is impossible'; END IF;
END $undo_guard$;

-- Restore the 0198 and 0010 bodies byte for byte, then the 0198 score body is restored as score_tier2 itself.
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


-- Restore the findings and scores of run ca156e39 from the backup (before values, same rows).
UPDATE findings fi SET direction = (b.row_data->>'direction')::finding_direction, dollar_impact = (b.row_data->>'dollar_impact')::numeric,
       title = b.row_data->>'title', fix_recommendation = b.row_data->>'fix_recommendation',
       evidence = b.row_data->'evidence', priority_score = (b.row_data->>'priority_score')::numeric, severity = (b.row_data->>'severity')::severity,
       detail = b.row_data->>'detail'
  FROM public.tier2_0208_backup b
 WHERE b.kind = 'finding' AND b.run_id = 'ca156e39-0521-4008-a27a-b92f8334924d' AND fi.id = (b.row_data->>'id')::uuid
   AND fi.run_id = 'ca156e39-0521-4008-a27a-b92f8334924d';
UPDATE audit_runs au SET totals = b.row_data->'totals' FROM public.tier2_0208_backup b
 WHERE b.kind = 'run_totals' AND b.run_id = 'ca156e39-0521-4008-a27a-b92f8334924d' AND au.id = 'ca156e39-0521-4008-a27a-b92f8334924d';
DELETE FROM provider_scores WHERE run_id = 'ca156e39-0521-4008-a27a-b92f8334924d';
INSERT INTO provider_scores SELECT (jsonb_populate_record(NULL::provider_scores, b.row_data)).*
  FROM public.tier2_0208_backup b WHERE b.kind = 'provider_score' AND b.run_id = 'ca156e39-0521-4008-a27a-b92f8334924d';
DELETE FROM fix_templates WHERE engine = 'chart_review' AND category IN ('procedure.repair','procedure.excision','em_level.em');
DROP FUNCTION IF EXISTS public.tier2_score_run(uuid);
DROP FUNCTION IF EXISTS public.tier2_classify(text, uuid, uuid, text, text, text, text, numeric, numeric, numeric, boolean);
DROP FUNCTION IF EXISTS public.tier2_price(uuid, uuid, text, text, text);
DROP FUNCTION IF EXISTS public.fix_for(text, text, text);
DROP FUNCTION IF EXISTS public.tier2_cpt_family(text);
ALTER TABLE provider_scores DROP COLUMN IF EXISTS same_fee_pct, DROP COLUMN IF EXISTS documentation_gap_pct,
  DROP COLUMN IF EXISTS not_priced_pct, DROP COLUMN IF EXISTS documentation_gap_sample_usd, DROP COLUMN IF EXISTS not_priced_lines;
DROP TABLE IF EXISTS public.tier2_0208_backup;
DELETE FROM drizzle.__drizzle_migrations WHERE hash = '765090ec66d836bc89564abaf19621ea84d18026881cafb14d749e33a9fd9cf1' AND created_at = 1798461092601;
COMMIT;
*/
