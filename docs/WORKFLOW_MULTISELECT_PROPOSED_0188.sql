-- PROPOSED ONLY — DO NOT APPLY WITHOUT BACKUP + EXPLICIT "GO" FROM FIZA
-- Proposed migration: 0188_workflow_questionnaire_multiselect.sql (v2 with live md5 + option guards)
-- Scope:
--   1. Verify live baselines (existence, pg_get_functiondef md5 hashes, and exact exclusive
--      option value/label pairs on Q1/Q3/Q5) before modifying anything.
--   2. Mark Q1 (q1_elig_method), Q3 (q3_auth_tracking), and Q5 (q5_cred_tracking)
--      as multi-select with verified exclusive option value 'none' on public.questionnaire_questions.
--   3. Update public.submit_questionnaire(jsonb) to accept scalar string or JSON string
--      array answers, enforce single-select and exclusive-'none' rules, normalize single
--      selections as scalar strings (100% backward-compatible) and 2+ selections as arrays.
--   4. Update public.workflow_score(uuid) so multi-select questions score by the strongest
--      selected option (MIN risk points) without double-counting question max points;
--      single answers and legacy 10-question responses keep exact scores (Az Family Health = 46).
--   5. Update public.engine_workflow(uuid) top_answers query only so multi-select answers
--      display combined labels with MIN risk points; all denial dollar math, thresholds,
--      and finding rules remain byte-identical.
--   6. Preserve exact live EXECUTE grants on all three functions:
--      - submit_questionnaire(jsonb): authenticated, service_role
--      - workflow_score(uuid):        service_role only
--      - engine_workflow(uuid):       service_role only
-- No RLS policies, table grants, dollar calculations, or existing saved responses are altered.

BEGIN;

DO $guard$
BEGIN
  IF to_regclass('public.questionnaire_questions') IS NULL
     OR to_regclass('public.questionnaire_responses') IS NULL
     OR to_regprocedure('public.submit_questionnaire(jsonb)') IS NULL
     OR to_regprocedure('public.workflow_score(uuid)') IS NULL
     OR to_regprocedure('public.engine_workflow(uuid)') IS NULL THEN
    RAISE EXCEPTION '0188_BASELINE_MISSING';
  END IF;
END $guard$;

DO $baseline$
BEGIN
  IF (SELECT md5(pg_get_functiondef(oid)) FROM pg_proc WHERE oid = 'public.submit_questionnaire(jsonb)'::regprocedure)
     IS DISTINCT FROM '985e3c1b3814edc4545a8e0ab0c00237' THEN
    RAISE EXCEPTION '0188_BASELINE_CHANGED_submit_questionnaire';
  END IF;
  IF (SELECT md5(pg_get_functiondef(oid)) FROM pg_proc WHERE oid = 'public.workflow_score(uuid)'::regprocedure)
     IS DISTINCT FROM 'a342fa850797d418974706ca1cc087ab' THEN
    RAISE EXCEPTION '0188_BASELINE_CHANGED_workflow_score';
  END IF;
  IF (SELECT md5(pg_get_functiondef(oid)) FROM pg_proc WHERE oid = 'public.engine_workflow(uuid)'::regprocedure)
     IS DISTINCT FROM 'd3bcf93915f6f2fe5d12a49412f4fb9f' THEN
    RAISE EXCEPTION '0188_BASELINE_CHANGED_engine_workflow';
  END IF;
END $baseline$;

DO $options_check$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.questionnaire_questions q,
         LATERAL jsonb_array_elements(q.options) o
    WHERE q.id = 'q1_elig_method'
      AND o->>'value' = 'none'
      AND o->>'label' = 'We don''t routinely verify'
  ) THEN
    RAISE EXCEPTION '0188_UNEXPECTED_EXCLUSIVE_OPTION_q1_elig_method';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.questionnaire_questions q,
         LATERAL jsonb_array_elements(q.options) o
    WHERE q.id = 'q3_auth_tracking'
      AND o->>'value' = 'none'
      AND o->>'label' = 'Not tracked'
  ) THEN
    RAISE EXCEPTION '0188_UNEXPECTED_EXCLUSIVE_OPTION_q3_auth_tracking';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.questionnaire_questions q,
         LATERAL jsonb_array_elements(q.options) o
    WHERE q.id = 'q5_cred_tracking'
      AND o->>'value' = 'none'
      AND o->>'label' = 'Not tracked'
  ) THEN
    RAISE EXCEPTION '0188_UNEXPECTED_EXCLUSIVE_OPTION_q5_cred_tracking';
  END IF;
END $options_check$;

-- 1. Question selection metadata (existing RLS questionnaire_questions_read covers SELECT)
ALTER TABLE public.questionnaire_questions
  ADD COLUMN IF NOT EXISTS multi_select boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS exclusive_values text[] NOT NULL DEFAULT '{}';

UPDATE public.questionnaire_questions
SET multi_select = true,
    exclusive_values = ARRAY['none']
WHERE id IN ('q1_elig_method', 'q3_auth_tracking', 'q5_cred_tracking');

-- 2. Multi-select-aware submit_questionnaire (backward-compatible with single-string callers)
CREATE OR REPLACE FUNCTION public.submit_questionnaire(p_answers jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org uuid := public.my_org_id();
  q record;
  v_raw jsonb;
  v_vals text[];
  v_clean text[];
  v_normalized jsonb := '{}'::jsonb;
  v_missing text[];
  v_invalid_multi text[];
  v_invalid_exclusive text[];
  v_has_non_string boolean;
BEGIN
  IF v_org IS NULL OR NOT public.is_practice_user(v_org) THEN
    RAISE EXCEPTION 'Only practice users can answer';
  END IF;
  IF p_answers IS NULL OR jsonb_typeof(p_answers) <> 'object' THEN
    RAISE EXCEPTION 'Please answer all workflow questions';
  END IF;

  FOR q IN SELECT * FROM public.questionnaire_questions ORDER BY position LOOP
    v_raw := p_answers -> q.id;
    v_vals := NULL;
    v_has_non_string := false;

    IF v_raw IS NULL OR jsonb_typeof(v_raw) = 'null' THEN
      v_missing := array_append(v_missing, q.position::text);
      CONTINUE;
    ELSIF jsonb_typeof(v_raw) = 'string' THEN
      v_vals := ARRAY[p_answers ->> q.id];
    ELSIF jsonb_typeof(v_raw) = 'array' THEN
      SELECT exists(
        SELECT 1
        FROM jsonb_array_elements(v_raw) el
        WHERE jsonb_typeof(el) <> 'string'
      ) INTO v_has_non_string;
      IF v_has_non_string THEN
        v_missing := array_append(v_missing, q.position::text);
        CONTINUE;
      END IF;
      SELECT array_agg(DISTINCT el) INTO v_vals
      FROM jsonb_array_elements_text(v_raw) el;
    ELSE
      v_missing := array_append(v_missing, q.position::text);
      CONTINUE;
    END IF;

    IF v_vals IS NULL OR array_length(v_vals, 1) IS NULL THEN
      v_missing := array_append(v_missing, q.position::text);
      CONTINUE;
    END IF;

    IF EXISTS (
      SELECT 1
      FROM unnest(v_vals) sv
      WHERE NOT EXISTS (
        SELECT 1
        FROM jsonb_array_elements(q.options) o
        WHERE o->>'value' = sv
      )
    ) THEN
      v_missing := array_append(v_missing, q.position::text);
      CONTINUE;
    END IF;

    SELECT array_agg(o->>'value' ORDER BY ord)
    INTO v_clean
    FROM jsonb_array_elements(q.options) WITH ORDINALITY AS t(o, ord)
    WHERE (o->>'value') = ANY(v_vals);

    IF v_clean IS NULL OR array_length(v_clean, 1) IS NULL THEN
      v_missing := array_append(v_missing, q.position::text);
      CONTINUE;
    END IF;

    IF NOT q.multi_select AND array_length(v_clean, 1) > 1 THEN
      v_invalid_multi := array_append(v_invalid_multi, q.position::text);
      CONTINUE;
    END IF;

    IF array_length(v_clean, 1) > 1
       AND coalesce(array_length(q.exclusive_values, 1), 0) > 0
       AND (v_clean && q.exclusive_values) THEN
      v_invalid_exclusive := array_append(v_invalid_exclusive, q.position::text);
      CONTINUE;
    END IF;

    IF array_length(v_clean, 1) = 1 THEN
      v_normalized := v_normalized || jsonb_build_object(q.id, to_jsonb(v_clean[1]));
    ELSE
      v_normalized := v_normalized || jsonb_build_object(q.id, to_jsonb(v_clean));
    END IF;
  END LOOP;

  IF v_missing IS NOT NULL THEN
    RAISE EXCEPTION 'Please answer question(s) %', array_to_string(v_missing, ', ');
  END IF;
  IF v_invalid_multi IS NOT NULL THEN
    RAISE EXCEPTION 'Please choose only one answer for question(s) %', array_to_string(v_invalid_multi, ', ');
  END IF;
  IF v_invalid_exclusive IS NOT NULL THEN
    RAISE EXCEPTION 'Please do not combine an exclusive "none" answer with other options on question(s) %', array_to_string(v_invalid_exclusive, ', ');
  END IF;

  INSERT INTO public.questionnaire_responses (org_id, answers, submitted_by, submitted_at)
  VALUES (v_org, v_normalized, auth.uid(), now())
  ON CONFLICT (org_id) DO UPDATE
    SET answers = excluded.answers,
        submitted_by = excluded.submitted_by,
        submitted_at = now();

  RETURN public.workflow_score(v_org);
END $$;

REVOKE ALL ON FUNCTION public.submit_questionnaire(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_questionnaire(jsonb) TO authenticated, service_role;

-- 3. Strongest-option (MIN risk points) scoring per answered question
CREATE OR REPLACE FUNCTION public.workflow_score(p_org uuid)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH per_question AS (
    SELECT
      q.id,
      min((o->>'points')::numeric) AS earned_points,
      (SELECT max((mo->>'points')::numeric) FROM jsonb_array_elements(q.options) mo) AS max_points
    FROM public.questionnaire_responses r
    CROSS JOIN public.questionnaire_questions q
    CROSS JOIN LATERAL jsonb_array_elements(q.options) o
    WHERE r.org_id = p_org
      AND (
        (jsonb_typeof(r.answers -> q.id) = 'string' AND o->>'value' = r.answers ->> q.id)
        OR (
          jsonb_typeof(r.answers -> q.id) = 'array'
          AND EXISTS (
            SELECT 1
            FROM jsonb_array_elements(r.answers -> q.id) sel
            WHERE jsonb_typeof(sel) = 'string'
              AND sel #>> '{}' = o->>'value'
          )
        )
      )
    GROUP BY q.id, q.options
  )
  SELECT coalesce(
    least(
      100,
      round(100.0 * sum(earned_points) / nullif(sum(max_points), 0))
    )::int,
    0
  )
  FROM per_question
$$;

REVOKE ALL ON FUNCTION public.workflow_score(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.workflow_score(uuid) TO service_role;

-- 4. engine_workflow: keep denial math/thresholds/findings identical; read multi-select top_answers via MIN points
CREATE OR REPLACE FUNCTION public.engine_workflow(p_run uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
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
      select q.question,
             string_agg(o->>'label', ', ' order by ord) as answer,
             min((o->>'points')::int) as points
      from questionnaire_responses r
      cross join questionnaire_questions q
      cross join lateral jsonb_array_elements(q.options) with ordinality as opt(o, ord)
      where r.org_id = x.org
        and (
          (jsonb_typeof(r.answers -> q.id) = 'string' and o->>'value' = r.answers ->> q.id)
          or (
            jsonb_typeof(r.answers -> q.id) = 'array'
            and exists (
              select 1
              from jsonb_array_elements(r.answers -> q.id) sel
              where jsonb_typeof(sel) = 'string'
                and sel #>> '{}' = o->>'value'
            )
          )
        )
      group by q.id, q.question
      having min((o->>'points')::int) > 0
      order by min((o->>'points')::int) desc limit 3) t;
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

REVOKE ALL ON FUNCTION public.engine_workflow(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.engine_workflow(uuid) TO service_role;

COMMIT;

/*
-- UNDO SQL (run only if reverting 0188; note any multi-select array answers saved after 0188
-- would first need to be reduced to their strongest single value if reverting permanently):
BEGIN;

CREATE OR REPLACE FUNCTION public.submit_questionnaire(p_answers jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
declare v_org uuid := public.my_org_id(); q record; v_missing text[];
begin
  if v_org is null or not public.is_practice_user(v_org) then raise exception 'Only practice users can answer'; end if;
  for q in select * from questionnaire_questions order by position loop
    if not exists (select 1 from jsonb_array_elements(q.options) o where o->>'value' = p_answers->>q.id) then
      v_missing := array_append(v_missing, q.position::text);
    end if;
  end loop;
  if v_missing is not null then raise exception 'Please answer question(s) %', array_to_string(v_missing, ', '); end if;
  insert into questionnaire_responses (org_id, answers, submitted_by, submitted_at)
  values (v_org, p_answers, auth.uid(), now())
  on conflict (org_id) do update set answers = excluded.answers, submitted_by = excluded.submitted_by, submitted_at = now();
  return public.workflow_score(v_org);
end $$;

CREATE OR REPLACE FUNCTION public.workflow_score(p_org uuid)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce(
    least(
      100,
      round(
        100.0 * sum((o->>'points')::numeric)
        / nullif(
            sum((SELECT max((mo->>'points')::numeric) FROM jsonb_array_elements(q.options) mo)),
            0
          )
      )
    )::int,
    0
  )
  FROM public.questionnaire_responses r
  CROSS JOIN public.questionnaire_questions q
  CROSS JOIN LATERAL jsonb_array_elements(q.options) o
  WHERE r.org_id = p_org AND o->>'value' = r.answers->>q.id
$$;

CREATE OR REPLACE FUNCTION public.engine_workflow(p_run uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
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

REVOKE ALL ON FUNCTION public.submit_questionnaire(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_questionnaire(jsonb) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.workflow_score(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.workflow_score(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.engine_workflow(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.engine_workflow(uuid) TO service_role;

ALTER TABLE public.questionnaire_questions
  DROP COLUMN IF EXISTS exclusive_values,
  DROP COLUMN IF EXISTS multi_select;

COMMIT;
*/