-- UNAPPLIED. Run forward only; undo is inert inside the final block comment.
BEGIN;
DO $journal$ BEGIN
  IF (SELECT count(*) FROM drizzle.__drizzle_migrations) <> 209 OR (SELECT max(created_at) FROM drizzle.__drizzle_migrations) IS DISTINCT FROM 1798461092601 THEN RAISE EXCEPTION 'STOP: apply 0208 first (209 journal rows)'; END IF;
END $journal$;

-- 0209: Tier 2 finding titles and fix text (Willow Creek TEST run ca156e39 only; no other run).
-- Replaces create_chart_findings (0208 body). Fix text uses the billed code's CPT family when the supported code is
-- undetermined, blank or null. An undercoding E/M or procedure finding is titled "billed X, documentation supports Y" and is low severity.
-- Recomputes title, severity and fix_recommendation of run ca156e39 E/M and procedure findings only: dollars, direction,
-- buckets and provider scores are unchanged. Backup tier2_0209_backup (service role only). Requires 0208 applied (journal 209).
-- Deploy the src change first. Nothing is applied by the agent.

DO $preflight$ BEGIN
  IF to_regprocedure('public.create_chart_findings(uuid,uuid)') IS NULL OR to_regprocedure('public.fix_for(text,text,text)') IS NULL
     OR to_regprocedure('public.tier2_classify(text,uuid,uuid,text,text,text,text,numeric,numeric,numeric,boolean)') IS NULL
     OR to_regclass('public.tier2_0208_backup') IS NULL THEN RAISE EXCEPTION 'STOP: 0208 is not applied (Tier 2 functions or backup missing)'; END IF;
  IF to_regclass('public.tier2_0209_backup') IS NOT NULL THEN RAISE EXCEPTION 'STOP: 0209 already applied'; END IF;
  IF md5(replace((SELECT prosrc FROM pg_proc WHERE oid = 'public.create_chart_findings(uuid,uuid)'::regprocedure), E'\r', '')) IS DISTINCT FROM 'e4b9a8c46a24ac108df73d80f17b734a' THEN RAISE EXCEPTION 'STOP: create_chart_findings is not the 0208 body'; END IF;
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
END $grants_pre$;

CREATE TABLE IF NOT EXISTS public.tier2_0209_backup (
  id bigserial PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  run_id uuid NOT NULL,
  kind text NOT NULL,
  row_data jsonb NOT NULL
);
ALTER TABLE public.tier2_0209_backup ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.tier2_0209_backup FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.tier2_0209_backup TO service_role;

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
           when v_cls->>'bucket' = 'undercode' then format('Procedure billed %s, documentation supports %s', v_billed, coalesce(nullif(btrim(v_sup), ''), 'a different level'))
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

DO $recompute$
DECLARE
  v_run uuid := 'ca156e39-0521-4008-a27a-b92f8334924d';
  f record; v_var text; v_sup text; v_billed text; v_bucket text; v_undercode boolean; v_title text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM audit_runs r JOIN organizations o ON o.id = r.org_id
                  WHERE r.id = v_run AND r.tier = 2 AND r.status = 'complete' AND o.is_test) THEN
    RAISE EXCEPTION 'STOP: run ca156e39 is not a Tier 2 test run waiting in QA';
  END IF;
  INSERT INTO public.tier2_0209_backup (run_id, kind, row_data)
    SELECT v_run, 'finding', to_jsonb(fi) FROM findings fi
     WHERE fi.run_id = v_run AND fi.engine = 'chart_review' AND fi.category IN ('em_level','procedure');
  IF NOT EXISTS (SELECT 1 FROM public.tier2_0209_backup WHERE run_id = v_run AND kind = 'finding') THEN
    RAISE EXCEPTION 'STOP: no findings backed up for run ca156e39';
  END IF;

  -- Title, severity and fix text only. A coder-edited title (ends in a coder suffix) is left as it is.
  FOR f IN
    SELECT fi.id, fi.category, fi.title, fi.evidence
      FROM findings fi
     WHERE fi.run_id = v_run AND fi.engine = 'chart_review' AND fi.category IN ('em_level','procedure') AND fi.status <> 'qa_rejected'
  LOOP
    v_var := coalesce(f.evidence->'coder_edit'->>'variance', f.evidence->>'variance');
    v_sup := coalesce(f.evidence->'coder_edit'->>'supported', f.evidence->>'supported');
    v_billed := f.evidence->>'billed';
    v_bucket := f.evidence->>'bucket';
    v_undercode := v_bucket = 'undercode' AND coalesce(v_var, '') <> 'missing_code';
    v_title := CASE WHEN f.category = 'procedure'
                    THEN format('Procedure billed %s, documentation supports %s', v_billed, coalesce(nullif(btrim(v_sup), ''), 'a different level'))
                    ELSE format('E/M billed %s, documentation supports %s', v_billed, coalesce(nullif(btrim(v_sup), ''), 'a different level')) END;
    UPDATE findings SET
        title = CASE WHEN v_undercode AND position(' (coder: ' in coalesce(f.title, '')) = 0 THEN v_title ELSE title END,
        severity = CASE WHEN v_bucket = 'undercode' THEN 'low'::severity ELSE severity END,
        fix_recommendation = public.fix_for('chart_review', f.category, coalesce(nullif(nullif(lower(btrim(v_sup)), 'undetermined'), ''), v_billed))
     WHERE id = f.id;
  END LOOP;

  IF EXISTS (SELECT 1 FROM findings WHERE run_id = v_run AND engine = 'chart_review' AND category IN ('em_level','procedure')
              AND status <> 'qa_rejected' AND evidence->>'bucket' = 'undercode' AND severity <> 'low') THEN
    RAISE EXCEPTION 'STOP: an undercode finding is not low severity after the recompute';
  END IF;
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
  IF has_table_privilege('anon', 'public.tier2_0209_backup', 'SELECT') OR has_table_privilege('authenticated', 'public.tier2_0209_backup', 'SELECT')
     OR has_table_privilege('anon', 'public.tier2_0209_backup', 'INSERT') OR has_table_privilege('authenticated', 'public.tier2_0209_backup', 'INSERT')
  THEN RAISE EXCEPTION 'STOP: tier2_0209_backup is readable or writable by anon or authenticated'; END IF;
END $post_tables$;

INSERT INTO drizzle.__drizzle_migrations(hash,created_at) VALUES ('f874b5c7e478468510c9240cee159e6d8b049e94fccdad38273abe3919baef90', 1798547492601);
COMMIT;
SELECT count(*) AS journal_rows FROM drizzle.__drizzle_migrations;

/* UNDO: copy only the contents of this comment into a separate SQL-editor run.
BEGIN;
DO $undo_guard$ BEGIN
  IF (SELECT count(*) FROM drizzle.__drizzle_migrations) <> 210 OR (SELECT max(created_at) FROM drizzle.__drizzle_migrations) IS DISTINCT FROM 1798547492601 THEN RAISE EXCEPTION 'STOP: 0209 is not the last journal row (210 rows)'; END IF;
  IF md5(replace((SELECT prosrc FROM pg_proc WHERE oid = 'public.create_chart_findings(uuid,uuid)'::regprocedure), E'\r', '')) IS DISTINCT FROM '2446b1637f2366e871f2ec9873793edd' THEN RAISE EXCEPTION 'STOP: create_chart_findings is not the 0209 body'; END IF;
  IF to_regclass('public.tier2_0209_backup') IS NULL THEN RAISE EXCEPTION 'STOP: tier2_0209_backup is missing'; END IF;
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
           when v_var = 'unsupported' then format('E/M %s not supported by the note', v_billed)
           else format('E/M billed %s, documentation supports %s', v_billed, coalesce(v_sup, 'a different level')) end,
      x->>'rationale', e.provider_id, v_line.id, p_encounter,
      (v_cls->>'direction')::finding_direction,
      (case when v_var = 'unsupported' then 'high' else 'medium' end)::severity, round(v_usd, 2),
      jsonb_build_object('rule', '9.5 E/M review', 'variance', v_var, 'billed', v_billed, 'supported', v_sup,
        'bucket', v_cls->>'bucket', 'price_source', v_cls->>'price_source', 'billed_rate', v_cls->'billed_rate',
        'supported_rate', v_cls->'supported_rate', 'not_billable', v_nb_mod,
        'method', x->>'method_used', 'mdm', x->'mdm', 'time_minutes', x->'time_documented_minutes',
        'confidence', x->'confidence', 'quotes', (select coalesce(jsonb_agg(q), '[]') from (
            select x->'mdm'->'problems'->>'evidence' q union all select x->'mdm'->'data'->>'evidence'
            union all select x->'mdm'->'risk'->>'evidence') qq where q is not null and q <> ''),
        'evidence_found', not (v_missing ? 'em_review'), 'needs_human_attention', v_attn, 'ai_review_id', p_review), public.fix_for('chart_review', 'em_level', coalesce(v_sup, v_billed)));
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
           when v_var = 'unsupported' then format('Procedure %s not supported by the note', v_billed)
           else format('Procedure billed %s x%s, supported %s x%s', v_billed, coalesce(x->>'units_billed', '1'),
                       coalesce(v_sup, '-'), coalesce(x->>'units_supported', '-')) end,
      x->>'rationale', e.provider_id, v_line.id, p_encounter,
      (v_cls->>'direction')::finding_direction,
      (case when v_var = 'unsupported' then 'high' else 'medium' end)::severity, round(v_usd, 2),
      jsonb_build_object('rule', '9.5 procedure review', 'variance', v_var, 'billed', v_billed, 'supported', v_sup,
        'bucket', v_cls->>'bucket', 'price_source', v_cls->>'price_source', 'billed_rate', v_cls->'billed_rate',
        'supported_rate', v_cls->'supported_rate',
        'units_billed', x->'units_billed', 'units_supported', x->'units_supported', 'confidence', x->'confidence',
        'quotes', jsonb_build_array(x->>'evidence'), 'evidence_found', not (v_missing ? ('procedure:' || v_billed)),
        'needs_human_attention', coalesce((x->>'confidence')::numeric, 0) < v_minconf or v_missing ? ('procedure:' || v_billed),
        'ai_review_id', p_review), public.fix_for('chart_review', 'procedure', coalesce(v_sup, v_billed)));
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

UPDATE findings fi SET title = b.row_data->>'title', severity = (b.row_data->>'severity')::severity,
       fix_recommendation = b.row_data->>'fix_recommendation'
  FROM public.tier2_0209_backup b
 WHERE b.kind = 'finding' AND b.run_id = 'ca156e39-0521-4008-a27a-b92f8334924d' AND fi.id = (b.row_data->>'id')::uuid AND fi.run_id = 'ca156e39-0521-4008-a27a-b92f8334924d';
DROP TABLE IF EXISTS public.tier2_0209_backup;
DELETE FROM drizzle.__drizzle_migrations WHERE hash = 'f874b5c7e478468510c9240cee159e6d8b049e94fccdad38273abe3919baef90' AND created_at = 1798547492601;
COMMIT;
*/
