-- UNAPPLIED. Run forward only; undo is inert inside the final block comment.
BEGIN;
DO $journal$ BEGIN
  IF (SELECT count(*) FROM drizzle.__drizzle_migrations) <> 195 OR (SELECT max(created_at) FROM drizzle.__drizzle_migrations) IS DISTINCT FROM 1797251492601 THEN RAISE EXCEPTION 'STOP: apply 0194 first (195 journal rows)'; END IF;
END $journal$;

-- 0195: open approved Test-only features; preserve flags, plan checks, RLS and all report calculations.
DO $preflight$ BEGIN
  IF md5(pg_get_functiondef('public._changes_0186_enabled(uuid)'::regprocedure)) IS DISTINCT FROM '8ac1c064f3bac269476381a67914b721' THEN RAISE EXCEPTION 'STOP: _changes_0186_enabled baseline changed'; END IF;
  IF md5(pg_get_functiondef('public._supplemental_enabled(uuid)'::regprocedure)) IS DISTINCT FROM 'aa62fdb4c01c9ab67c41a819b0093e96' THEN RAISE EXCEPTION 'STOP: _supplemental_enabled baseline changed'; END IF;
  IF md5(pg_get_functiondef('public.report_input_snapshot_0187()'::regprocedure)) IS DISTINCT FROM '1067ccd7744900c345bfd7325bba37c3' THEN RAISE EXCEPTION 'STOP: report_input_snapshot_0187 baseline changed'; END IF;
  IF md5(pg_get_functiondef('public.report_metric_claims_page(uuid,text,integer,integer,uuid,date,date)'::regprocedure)) IS DISTINCT FROM 'fad4f7c2a0d468debb2f5ff42922a371' THEN RAISE EXCEPTION 'STOP: report_metric_claims_page baseline changed'; END IF;
  IF md5(pg_get_functiondef('public.report_overview_claims_0189()'::regprocedure)) IS DISTINCT FROM 'b87fc781de037d970b5a7c003877975b' THEN RAISE EXCEPTION 'STOP: report_overview_claims_0189 baseline changed'; END IF;
END $preflight$;

CREATE OR REPLACE FUNCTION public._changes_0186_enabled(p_org uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT coalesce(p_org IS NOT NULL AND EXISTS(
   SELECT 1 FROM public.organizations o JOIN public.feature_flags f ON f.flag='changes_0186'
   WHERE o.id=p_org AND f.enabled=true),false)
$function$;
ALTER FUNCTION public._changes_0186_enabled(uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public._changes_0186_enabled(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public._changes_0186_enabled(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public._supplemental_enabled(p_org uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT p_org IS NOT NULL
    AND EXISTS(SELECT 1 FROM public.organizations o WHERE o.id=p_org)
    AND EXISTS(SELECT 1 FROM public.feature_flags f WHERE f.flag='supplemental_audit' AND f.enabled)
$function$;
ALTER FUNCTION public._supplemental_enabled(uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public._supplemental_enabled(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public._supplemental_enabled(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.report_input_snapshot_0187()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  r public.audit_runs;
  previous jsonb;
  v_data jsonb;
  v_response jsonb;
  v_denials jsonb;
  v_overview jsonb;
  normal_days int;
  medicaid_days int;
BEGIN
  SELECT * INTO r FROM public.audit_runs WHERE id = NEW.run_id AND org_id = NEW.org_id;
  IF r.id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT payload INTO previous FROM public.reports WHERE run_id = NEW.run_id ORDER BY version DESC LIMIT 1;
  IF previous IS NOT NULL THEN
    IF previous ? 'data_reviewed' THEN NEW.payload := NEW.payload || jsonb_build_object('data_reviewed', previous->'data_reviewed'); END IF;
    IF previous ? 'no_payer_response' THEN NEW.payload := NEW.payload || jsonb_build_object('no_payer_response', previous->'no_payer_response'); END IF;
    IF previous ? 'appendix_snapshot' THEN NEW.payload := NEW.payload || jsonb_build_object('appendix_snapshot', previous->'appendix_snapshot'); END IF;
    IF previous ? 'overview_v1' THEN NEW.payload := NEW.payload || jsonb_build_object('overview_v1', previous->'overview_v1'); END IF;
    RETURN NEW;
  END IF;

  WITH period_claims AS (
    SELECT c.id FROM public.claims c WHERE c.org_id = r.org_id AND c.dos BETWEEN r.period_start AND r.period_end
  ), per_claim AS (
    SELECT c.id, count(cl.id) lines,
           count(cl.id) FILTER (WHERE EXISTS (SELECT 1 FROM public.denials d WHERE d.claim_line_id = cl.id AND d.org_id = r.org_id)) denied
    FROM period_claims c LEFT JOIN public.claim_lines cl ON cl.claim_id = c.id GROUP BY c.id
  )
  SELECT jsonb_build_object(
    'claims', count(*), 'lines', coalesce(sum(lines), 0),
    'billed', (SELECT coalesce(sum(cl.charge), 0) FROM public.claim_lines cl JOIN period_claims c ON c.id = cl.claim_id),
    'paid', (SELECT coalesce(sum(m.paid), 0) FROM public.remits m JOIN public.claim_lines cl ON cl.id = m.claim_line_id JOIN period_claims c ON c.id = cl.claim_id WHERE m.org_id = r.org_id),
    'denied_claims', count(*) FILTER (WHERE denied > 0),
    'fully_denied', count(*) FILTER (WHERE denied > 0 AND denied = lines),
    'partially_denied', count(*) FILTER (WHERE denied > 0 AND denied < lines)
  ) INTO v_data FROM per_claim;
  NEW.payload := NEW.payload || jsonb_build_object('data_reviewed', v_data);

  normal_days := public.get_setting('report.no_response_days', 30)::int;
  medicaid_days := public.get_setting('report.no_response_medicaid_days', 45)::int;
  IF normal_days < 0 OR medicaid_days < 0 THEN RAISE EXCEPTION 'Invalid report follow-up settings'; END IF;

  WITH events AS (
    SELECT e.*, f.created_at, coalesce(e.accepted_at, e.resubmitted_at, e.rejected_at, e.submitted_at, f.created_at) event_at
    FROM public.rejection_events e JOIN public.files f ON f.id = e.source_file_id AND f.org_id = e.org_id
    WHERE e.org_id = r.org_id AND f.status = 'parsed'
      AND coalesce(e.submitted_at, e.rejected_at, f.created_at)::date BETWEEN r.period_start AND r.period_end
  ), latest AS (
    SELECT DISTINCT ON (claim_key_hash) claim_key_hash, claim_id, status FROM events WHERE scope = 'claim'
    ORDER BY claim_key_hash, event_at DESC, created_at DESC, source_row DESC, id DESC
  ), unmatched AS (
    SELECT c.id, c.total_charge, coalesce(py.name, 'Unknown payer') payer,
           CASE WHEN py.payer_type IN ('medicaid', 'medicaid_mco') THEN medicaid_days ELSE normal_days END days,
           public.report_follow_up_date_0187(c.submitted_at, c.claim_created, c.dos) follow_up_start
    FROM public.claims c LEFT JOIN public.payers py ON py.id = c.payer_id
    WHERE c.org_id = r.org_id AND c.dos BETWEEN r.period_start AND r.period_end
      AND NOT EXISTS (SELECT 1 FROM public.remits m JOIN public.claim_lines cl ON cl.id = m.claim_line_id WHERE cl.claim_id = c.id AND m.org_id = r.org_id)
      AND NOT EXISTS (SELECT 1 FROM latest e WHERE e.claim_id = c.id AND e.status IN ('open', 'rejected'))
  ), overdue AS (SELECT * FROM unmatched WHERE follow_up_start <= r.period_end - days), payer_rows AS (
    SELECT payer, count(*) claims, sum(total_charge) billed, days follow_up_days FROM overdue GROUP BY payer, days
  )
  SELECT jsonb_build_object(
    'as_of', r.period_end,
    'claims', (SELECT count(*) FROM overdue),
    'billed', (SELECT coalesce(sum(total_charge), 0) FROM overdue),
    'rejected_open', (SELECT count(*) FROM latest WHERE status IN ('open', 'rejected')),
    'by_payer', coalesce((SELECT jsonb_agg(to_jsonb(payer_rows) ORDER BY payer) FROM payer_rows), '[]'::jsonb)
  ) INTO v_response;
  NEW.payload := NEW.payload || jsonb_build_object('no_payer_response', v_response);

  WITH ids AS (
    SELECT DISTINCT i::uuid id FROM public.findings f CROSS JOIN LATERAL jsonb_array_elements_text(f.evidence->'line_ids') i
    WHERE f.run_id = NEW.run_id AND f.org_id = NEW.org_id AND f.engine = 'denials' AND f.category = 'recoverable' AND f.status <> 'qa_rejected'
  ), rows AS (
    SELECT jsonb_build_object(
      'claim_number', '••' || right(c.claim_number, 4), 'dos', c.dos, 'cpt', cl.cpt,
      'modifiers', array_to_string(cl.modifiers, ','), 'payer', py.name, 'billed', cl.charge,
      'allowed', cl.allowed, 'paid', cl.paid, 'expected', NULL, 'variance', NULL,
      'carc', d.carc, 'denial_category', d.category, 'appeal_deadline', d.appeal_deadline
    ) row
    FROM ids JOIN public.claim_lines cl ON cl.id = ids.id JOIN public.claims c ON c.id = cl.claim_id
    LEFT JOIN public.payers py ON py.id = c.payer_id LEFT JOIN public.denials d ON d.claim_line_id = cl.id AND d.org_id = NEW.org_id
    WHERE c.org_id = NEW.org_id
  )
  SELECT coalesce(jsonb_agg(row ORDER BY row->>'appeal_deadline', row->>'dos', row->>'claim_number', row->>'cpt'), '[]'::jsonb)
  INTO v_denials FROM rows;

  IF NEW.payload->'underpayments'->>'lines' = '0' AND NEW.payload->'underpayments'->>'period_usd' = '0' THEN
    NEW.payload := NEW.payload || jsonb_build_object('appendix_snapshot', jsonb_build_object('denials', v_denials, 'underpayments', '[]'::jsonb));
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.feature_flags f
    WHERE f.flag = 'report_overview_v1'
      AND f.enabled = true
      AND (r.org_id = ANY(f.organization_allow_list) OR f.rollout_percent = 100)
  ) THEN
    v_overview := public._overview_v1_compute(NEW.run_id, NEW.payload, NULL, false);
    IF v_overview IS NOT NULL THEN
      NEW.payload := NEW.payload || jsonb_build_object('overview_v1', v_overview);
    END IF;
  END IF;

  RETURN NEW;
END $function$;
ALTER FUNCTION public.report_input_snapshot_0187() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.report_input_snapshot_0187() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.report_input_snapshot_0187() TO service_role;

CREATE OR REPLACE FUNCTION public.report_metric_claims_page(p_report uuid, p_metric text, p_offset integer DEFAULT 0, p_limit integer DEFAULT 50, p_payer uuid DEFAULT NULL::uuid, p_from date DEFAULT NULL::date, p_to date DEFAULT NULL::date)
 RETURNS TABLE(total_count bigint, claim_id uuid, claim_line_id uuid, claim_number text, dos date, payer_id uuid, payer_name text, provider_id uuid, provider_name text, cpt text, billed numeric, expected numeric, paid numeric, balance numeric, amount numeric, status text, denial_code text, patient_masked text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_rep public.reports;
  v_off int := GREATEST(COALESCE(p_offset, 0), 0);
  v_lim int := LEAST(GREATEST(COALESCE(p_limit, 50), 1), 200);
BEGIN
  IF p_report IS NULL OR p_metric IS NULL OR btrim(p_metric) = '' THEN
    RAISE EXCEPTION 'Invalid metric query' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_rep FROM public.reports WHERE id = p_report;

  IF v_rep.id IS NULL
     OR NOT public.security_session_valid()
     OR NOT (public.is_member(v_rep.org_id) OR public.is_admin())
     OR NOT public.can_see_phi(v_rep.org_id)
     OR public.report_locked_for_caller(v_rep.org_id) THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  -- Enforce published, visible, current-version report and overview_v1 flag.
  IF v_rep.published_at IS NULL
     OR v_rep.unpublished_at IS NOT NULL
     OR v_rep.withdrawn_at IS NOT NULL
     OR NOT public.report_release_visible(v_rep.id)
     OR EXISTS (
       SELECT 1 FROM public.reports r2
       WHERE r2.run_id = v_rep.run_id
         AND r2.published_at IS NOT NULL
         AND r2.unpublished_at IS NULL
         AND r2.withdrawn_at IS NULL
         AND r2.version > v_rep.version
     )
     OR NOT EXISTS (
       SELECT 1 FROM public.organizations o
       JOIN public.feature_flags f ON f.flag = 'report_overview_v1'
       WHERE o.id = v_rep.org_id
         AND f.enabled = true
         AND (o.id = ANY(f.organization_allow_list) OR f.rollout_percent = 100)
     ) THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.audit_log (actor_id, org_id, action, entity, entity_id)
  VALUES (auth.uid(), v_rep.org_id, 'view_overview_metric_claims', 'reports', v_rep.id);

  RETURN QUERY
  WITH base AS (
    SELECT
      rmc.claim_id,
      rmc.claim_line_id,
      rmc.amount,
      CASE WHEN c.claim_number IS NULL THEN NULL ELSE '••' || right(c.claim_number, 4) END AS claim_number,
      c.dos,
      c.payer_id,
      COALESCE(py.name, 'Unknown payer') AS payer_name,
      c.provider_id,
      COALESCE(pr.full_name, 'Unknown provider') AS provider_name,
      cl.cpt,
      COALESCE(cl.charge, c.total_charge, 0)::numeric(12,2) AS billed,
      CASE
        WHEN rmc.claim_line_id IS NOT NULL THEN
          (SELECT ROUND(COALESCE(SUM(m.paid), 0), 2)
           FROM public.remits m
           WHERE m.claim_line_id = rmc.claim_line_id AND m.org_id = v_rep.org_id)
        ELSE
          (SELECT ROUND(COALESCE(SUM(m.paid), 0), 2)
           FROM public.remits m
           JOIN public.claim_lines cl2 ON cl2.id = m.claim_line_id
           WHERE cl2.claim_id = c.id AND m.org_id = v_rep.org_id)
      END AS paid,
      CASE
        WHEN rmc.claim_line_id IS NOT NULL THEN
          (SELECT ROUND(COALESCE(SUM(m.patient_resp), 0) + COALESCE(SUM(
             (SELECT COALESCE(SUM((adj->>'amount')::numeric), 0)
              FROM jsonb_array_elements(COALESCE(m.adjustments, '[]'::jsonb)) adj
              WHERE adj->>'group' = 'CO' AND adj->>'carc' = '45')
           ), 0), 2)
           FROM public.remits m
           WHERE m.claim_line_id = rmc.claim_line_id AND m.org_id = v_rep.org_id)
        ELSE
          (SELECT ROUND(COALESCE(SUM(m.patient_resp), 0) + COALESCE(SUM(
             (SELECT COALESCE(SUM((adj->>'amount')::numeric), 0)
              FROM jsonb_array_elements(COALESCE(m.adjustments, '[]'::jsonb)) adj
              WHERE adj->>'group' = 'CO' AND adj->>'carc' = '45')
           ), 0), 2)
           FROM public.remits m
           JOIN public.claim_lines cl2 ON cl2.id = m.claim_line_id
           WHERE cl2.claim_id = c.id AND m.org_id = v_rep.org_id)
      END AS pr_and_co45,
      CASE
        WHEN rmc.metric_key = 'underpayments' AND rmc.claim_line_id IS NOT NULL THEN
          ROUND(COALESCE(cl.allowed, 0) + rmc.amount, 2)
        ELSE NULL::numeric
      END AS expected,
      COALESCE(c.status, 'submitted') AS status,
      CASE
        WHEN rmc.claim_line_id IS NOT NULL THEN
          (SELECT string_agg(DISTINCT CASE WHEN d.group_code IS NOT NULL THEN d.group_code || '-' || d.carc ELSE d.carc END, ', ')
           FROM public.denials d
           WHERE d.claim_line_id = rmc.claim_line_id AND d.org_id = v_rep.org_id)
        ELSE
          COALESCE(
            (SELECT string_agg(DISTINCT CASE WHEN d.group_code IS NOT NULL THEN d.group_code || '-' || d.carc ELSE d.carc END, ', ')
             FROM public.denials d
             JOIN public.claim_lines cl2 ON cl2.id = d.claim_line_id
             WHERE cl2.claim_id = c.id AND d.org_id = v_rep.org_id),
            (SELECT e.rejection_code
             FROM public.rejection_events e
             WHERE e.claim_id = c.id AND e.org_id = v_rep.org_id AND e.scope = 'claim'
             ORDER BY COALESCE(e.accepted_at, e.resubmitted_at, e.rejected_at, e.submitted_at) DESC NULLS LAST, e.id DESC
             LIMIT 1)
          )
      END AS denial_code,
      CASE WHEN c.patient_hash IS NULL THEN NULL ELSE '••' || right(c.patient_hash, 4) END AS patient_masked
    FROM public.report_metric_claims rmc
    JOIN public.claims c ON c.id = rmc.claim_id AND c.org_id = v_rep.org_id
    LEFT JOIN public.claim_lines cl ON cl.id = rmc.claim_line_id
    LEFT JOIN public.payers py ON py.id = c.payer_id
    LEFT JOIN public.providers pr ON pr.id = c.provider_id
    WHERE rmc.report_id = v_rep.id
      AND rmc.org_id = v_rep.org_id
      AND rmc.metric_key = p_metric
      AND (p_payer IS NULL OR c.payer_id = p_payer)
      AND (p_from IS NULL OR c.dos >= p_from)
      AND (p_to IS NULL OR c.dos <= p_to)
  )
  SELECT
    COUNT(*) OVER()::bigint AS total_count,
    b.claim_id,
    b.claim_line_id,
    b.claim_number,
    b.dos,
    b.payer_id,
    b.payer_name,
    b.provider_id,
    b.provider_name,
    b.cpt,
    b.billed,
    b.expected,
    b.paid,
    ROUND(GREATEST(b.billed - b.paid - b.pr_and_co45, 0), 2) AS balance,
    b.amount,
    b.status,
    b.denial_code,
    b.patient_masked
  FROM base b
  ORDER BY b.dos DESC NULLS LAST, b.claim_id, b.claim_line_id NULLS FIRST
  LIMIT v_lim
  OFFSET v_off;
END $function$;
ALTER FUNCTION public.report_metric_claims_page(uuid,text,integer,integer,uuid,date,date) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.report_metric_claims_page(uuid,text,integer,integer,uuid,date,date) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.report_metric_claims_page(uuid,text,integer,integer,uuid,date,date) TO authenticated;

CREATE OR REPLACE FUNCTION public.report_overview_claims_0189()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_prev_report uuid;
BEGIN
  IF NOT (NEW.payload ? 'overview_v1') THEN
    RETURN NEW;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.organizations WHERE id = NEW.org_id) THEN
    RETURN NEW;
  END IF;

  SELECT r.id INTO v_prev_report
  FROM public.reports r
  WHERE r.run_id = NEW.run_id
    AND r.id <> NEW.id
    AND EXISTS (SELECT 1 FROM public.report_metric_claims rmc WHERE rmc.report_id = r.id)
  ORDER BY r.version DESC
  LIMIT 1;

  IF v_prev_report IS NOT NULL THEN
    INSERT INTO public.report_metric_claims (report_id, org_id, metric_key, claim_id, claim_line_id, amount)
    SELECT NEW.id, NEW.org_id, rmc.metric_key, rmc.claim_id, rmc.claim_line_id, rmc.amount
    FROM public.report_metric_claims rmc
    WHERE rmc.report_id = v_prev_report;
  ELSE
    PERFORM public._overview_v1_compute(NEW.run_id, NEW.payload, NEW.id, true);
  END IF;

  RETURN NEW;
END $function$;
ALTER FUNCTION public.report_overview_claims_0189() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.report_overview_claims_0189() FROM PUBLIC, anon, authenticated, service_role;


INSERT INTO drizzle.__drizzle_migrations(hash,created_at) VALUES ('65c602dd75d9ef382b7ea99a5053de59aaef364238aa486a342d1621ba5ed27e', 1797337892601);
COMMIT;
SELECT count(*) AS journal_rows FROM drizzle.__drizzle_migrations;

/* UNDO: copy only the contents of this comment into a separate SQL-editor run.
BEGIN;
DO $undo_guard$ BEGIN
  IF (SELECT hash FROM drizzle.__drizzle_migrations ORDER BY created_at DESC LIMIT 1) IS DISTINCT FROM '65c602dd75d9ef382b7ea99a5053de59aaef364238aa486a342d1621ba5ed27e' OR (SELECT count(*) FROM drizzle.__drizzle_migrations) <> 196 THEN RAISE EXCEPTION 'STOP: 0195 must be the latest migration'; END IF;
END $undo_guard$;
DO $guard$ BEGIN IF md5(pg_get_functiondef('public._changes_0186_enabled(uuid)'::regprocedure)) IS DISTINCT FROM 'edd3a899df68a8b533710f17f9428588' THEN RAISE EXCEPTION 'STOP: _changes_0186_enabled changed after 0195'; END IF; END $guard$;
DO $guard$ BEGIN IF md5(pg_get_functiondef('public._supplemental_enabled(uuid)'::regprocedure)) IS DISTINCT FROM '56ef5a81065f0d9e4df98e10cdb40315' THEN RAISE EXCEPTION 'STOP: _supplemental_enabled changed after 0195'; END IF; END $guard$;
DO $guard$ BEGIN IF md5(pg_get_functiondef('public.report_input_snapshot_0187()'::regprocedure)) IS DISTINCT FROM '88a83110e72dcf96922ff3af878c4189' THEN RAISE EXCEPTION 'STOP: report_input_snapshot_0187 changed after 0195'; END IF; END $guard$;
DO $guard$ BEGIN IF md5(pg_get_functiondef('public.report_metric_claims_page(uuid,text,integer,integer,uuid,date,date)'::regprocedure)) IS DISTINCT FROM 'cc7f2fdc584ac134ce23683b9fe1c9db' THEN RAISE EXCEPTION 'STOP: report_metric_claims_page changed after 0195'; END IF; END $guard$;
DO $guard$ BEGIN IF md5(pg_get_functiondef('public.report_overview_claims_0189()'::regprocedure)) IS DISTINCT FROM 'a53dfef9a33e68d15ff1d317383d218e' THEN RAISE EXCEPTION 'STOP: report_overview_claims_0189 changed after 0195'; END IF; END $guard$;
CREATE OR REPLACE FUNCTION public._changes_0186_enabled(p_org uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT coalesce(p_org IS NOT NULL AND EXISTS(
   SELECT 1 FROM public.organizations o JOIN public.feature_flags f ON f.flag='changes_0186'
   WHERE o.id=p_org AND o.is_test=true AND f.enabled=true),false)
$function$;
ALTER FUNCTION public._changes_0186_enabled(uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public._changes_0186_enabled(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public._changes_0186_enabled(uuid) TO service_role;
CREATE OR REPLACE FUNCTION public._supplemental_enabled(p_org uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT p_org IS NOT NULL
    AND EXISTS(SELECT 1 FROM public.organizations o WHERE o.id=p_org AND o.is_test)
    AND EXISTS(SELECT 1 FROM public.feature_flags f WHERE f.flag='supplemental_audit' AND f.enabled)
$function$;
ALTER FUNCTION public._supplemental_enabled(uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public._supplemental_enabled(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public._supplemental_enabled(uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.report_input_snapshot_0187()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  r public.audit_runs;
  previous jsonb;
  v_data jsonb;
  v_response jsonb;
  v_denials jsonb;
  v_overview jsonb;
  normal_days int;
  medicaid_days int;
BEGIN
  SELECT * INTO r FROM public.audit_runs WHERE id = NEW.run_id AND org_id = NEW.org_id;
  IF r.id IS NULL OR NOT EXISTS (SELECT 1 FROM public.organizations WHERE id = r.org_id AND is_test) THEN
    RETURN NEW;
  END IF;

  SELECT payload INTO previous FROM public.reports WHERE run_id = NEW.run_id ORDER BY version DESC LIMIT 1;
  IF previous IS NOT NULL THEN
    IF previous ? 'data_reviewed' THEN NEW.payload := NEW.payload || jsonb_build_object('data_reviewed', previous->'data_reviewed'); END IF;
    IF previous ? 'no_payer_response' THEN NEW.payload := NEW.payload || jsonb_build_object('no_payer_response', previous->'no_payer_response'); END IF;
    IF previous ? 'appendix_snapshot' THEN NEW.payload := NEW.payload || jsonb_build_object('appendix_snapshot', previous->'appendix_snapshot'); END IF;
    IF previous ? 'overview_v1' THEN NEW.payload := NEW.payload || jsonb_build_object('overview_v1', previous->'overview_v1'); END IF;
    RETURN NEW;
  END IF;

  WITH period_claims AS (
    SELECT c.id FROM public.claims c WHERE c.org_id = r.org_id AND c.dos BETWEEN r.period_start AND r.period_end
  ), per_claim AS (
    SELECT c.id, count(cl.id) lines,
           count(cl.id) FILTER (WHERE EXISTS (SELECT 1 FROM public.denials d WHERE d.claim_line_id = cl.id AND d.org_id = r.org_id)) denied
    FROM period_claims c LEFT JOIN public.claim_lines cl ON cl.claim_id = c.id GROUP BY c.id
  )
  SELECT jsonb_build_object(
    'claims', count(*), 'lines', coalesce(sum(lines), 0),
    'billed', (SELECT coalesce(sum(cl.charge), 0) FROM public.claim_lines cl JOIN period_claims c ON c.id = cl.claim_id),
    'paid', (SELECT coalesce(sum(m.paid), 0) FROM public.remits m JOIN public.claim_lines cl ON cl.id = m.claim_line_id JOIN period_claims c ON c.id = cl.claim_id WHERE m.org_id = r.org_id),
    'denied_claims', count(*) FILTER (WHERE denied > 0),
    'fully_denied', count(*) FILTER (WHERE denied > 0 AND denied = lines),
    'partially_denied', count(*) FILTER (WHERE denied > 0 AND denied < lines)
  ) INTO v_data FROM per_claim;
  NEW.payload := NEW.payload || jsonb_build_object('data_reviewed', v_data);

  normal_days := public.get_setting('report.no_response_days', 30)::int;
  medicaid_days := public.get_setting('report.no_response_medicaid_days', 45)::int;
  IF normal_days < 0 OR medicaid_days < 0 THEN RAISE EXCEPTION 'Invalid report follow-up settings'; END IF;

  WITH events AS (
    SELECT e.*, f.created_at, coalesce(e.accepted_at, e.resubmitted_at, e.rejected_at, e.submitted_at, f.created_at) event_at
    FROM public.rejection_events e JOIN public.files f ON f.id = e.source_file_id AND f.org_id = e.org_id
    WHERE e.org_id = r.org_id AND f.status = 'parsed'
      AND coalesce(e.submitted_at, e.rejected_at, f.created_at)::date BETWEEN r.period_start AND r.period_end
  ), latest AS (
    SELECT DISTINCT ON (claim_key_hash) claim_key_hash, claim_id, status FROM events WHERE scope = 'claim'
    ORDER BY claim_key_hash, event_at DESC, created_at DESC, source_row DESC, id DESC
  ), unmatched AS (
    SELECT c.id, c.total_charge, coalesce(py.name, 'Unknown payer') payer,
           CASE WHEN py.payer_type IN ('medicaid', 'medicaid_mco') THEN medicaid_days ELSE normal_days END days,
           public.report_follow_up_date_0187(c.submitted_at, c.claim_created, c.dos) follow_up_start
    FROM public.claims c LEFT JOIN public.payers py ON py.id = c.payer_id
    WHERE c.org_id = r.org_id AND c.dos BETWEEN r.period_start AND r.period_end
      AND NOT EXISTS (SELECT 1 FROM public.remits m JOIN public.claim_lines cl ON cl.id = m.claim_line_id WHERE cl.claim_id = c.id AND m.org_id = r.org_id)
      AND NOT EXISTS (SELECT 1 FROM latest e WHERE e.claim_id = c.id AND e.status IN ('open', 'rejected'))
  ), overdue AS (SELECT * FROM unmatched WHERE follow_up_start <= r.period_end - days), payer_rows AS (
    SELECT payer, count(*) claims, sum(total_charge) billed, days follow_up_days FROM overdue GROUP BY payer, days
  )
  SELECT jsonb_build_object(
    'as_of', r.period_end,
    'claims', (SELECT count(*) FROM overdue),
    'billed', (SELECT coalesce(sum(total_charge), 0) FROM overdue),
    'rejected_open', (SELECT count(*) FROM latest WHERE status IN ('open', 'rejected')),
    'by_payer', coalesce((SELECT jsonb_agg(to_jsonb(payer_rows) ORDER BY payer) FROM payer_rows), '[]'::jsonb)
  ) INTO v_response;
  NEW.payload := NEW.payload || jsonb_build_object('no_payer_response', v_response);

  WITH ids AS (
    SELECT DISTINCT i::uuid id FROM public.findings f CROSS JOIN LATERAL jsonb_array_elements_text(f.evidence->'line_ids') i
    WHERE f.run_id = NEW.run_id AND f.org_id = NEW.org_id AND f.engine = 'denials' AND f.category = 'recoverable' AND f.status <> 'qa_rejected'
  ), rows AS (
    SELECT jsonb_build_object(
      'claim_number', '••' || right(c.claim_number, 4), 'dos', c.dos, 'cpt', cl.cpt,
      'modifiers', array_to_string(cl.modifiers, ','), 'payer', py.name, 'billed', cl.charge,
      'allowed', cl.allowed, 'paid', cl.paid, 'expected', NULL, 'variance', NULL,
      'carc', d.carc, 'denial_category', d.category, 'appeal_deadline', d.appeal_deadline
    ) row
    FROM ids JOIN public.claim_lines cl ON cl.id = ids.id JOIN public.claims c ON c.id = cl.claim_id
    LEFT JOIN public.payers py ON py.id = c.payer_id LEFT JOIN public.denials d ON d.claim_line_id = cl.id AND d.org_id = NEW.org_id
    WHERE c.org_id = NEW.org_id
  )
  SELECT coalesce(jsonb_agg(row ORDER BY row->>'appeal_deadline', row->>'dos', row->>'claim_number', row->>'cpt'), '[]'::jsonb)
  INTO v_denials FROM rows;

  IF NEW.payload->'underpayments'->>'lines' = '0' AND NEW.payload->'underpayments'->>'period_usd' = '0' THEN
    NEW.payload := NEW.payload || jsonb_build_object('appendix_snapshot', jsonb_build_object('denials', v_denials, 'underpayments', '[]'::jsonb));
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.feature_flags f
    WHERE f.flag = 'report_overview_v1'
      AND f.enabled = true
      AND (r.org_id = ANY(f.organization_allow_list) OR f.rollout_percent = 100)
  ) THEN
    v_overview := public._overview_v1_compute(NEW.run_id, NEW.payload, NULL, false);
    IF v_overview IS NOT NULL THEN
      NEW.payload := NEW.payload || jsonb_build_object('overview_v1', v_overview);
    END IF;
  END IF;

  RETURN NEW;
END $function$;
ALTER FUNCTION public.report_input_snapshot_0187() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.report_input_snapshot_0187() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.report_input_snapshot_0187() TO service_role;
CREATE OR REPLACE FUNCTION public.report_metric_claims_page(p_report uuid, p_metric text, p_offset integer DEFAULT 0, p_limit integer DEFAULT 50, p_payer uuid DEFAULT NULL::uuid, p_from date DEFAULT NULL::date, p_to date DEFAULT NULL::date)
 RETURNS TABLE(total_count bigint, claim_id uuid, claim_line_id uuid, claim_number text, dos date, payer_id uuid, payer_name text, provider_id uuid, provider_name text, cpt text, billed numeric, expected numeric, paid numeric, balance numeric, amount numeric, status text, denial_code text, patient_masked text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_rep public.reports;
  v_off int := GREATEST(COALESCE(p_offset, 0), 0);
  v_lim int := LEAST(GREATEST(COALESCE(p_limit, 50), 1), 200);
BEGIN
  IF p_report IS NULL OR p_metric IS NULL OR btrim(p_metric) = '' THEN
    RAISE EXCEPTION 'Invalid metric query' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_rep FROM public.reports WHERE id = p_report;

  IF v_rep.id IS NULL
     OR NOT public.security_session_valid()
     OR NOT (public.is_member(v_rep.org_id) OR public.is_admin())
     OR NOT public.can_see_phi(v_rep.org_id)
     OR public.report_locked_for_caller(v_rep.org_id) THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  -- Enforce published, visible, current-version report and Test + overview_v1 flag.
  IF v_rep.published_at IS NULL
     OR v_rep.unpublished_at IS NOT NULL
     OR v_rep.withdrawn_at IS NOT NULL
     OR NOT public.report_release_visible(v_rep.id)
     OR EXISTS (
       SELECT 1 FROM public.reports r2
       WHERE r2.run_id = v_rep.run_id
         AND r2.published_at IS NOT NULL
         AND r2.unpublished_at IS NULL
         AND r2.withdrawn_at IS NULL
         AND r2.version > v_rep.version
     )
     OR NOT EXISTS (
       SELECT 1 FROM public.organizations o
       JOIN public.feature_flags f ON f.flag = 'report_overview_v1'
       WHERE o.id = v_rep.org_id
         AND o.is_test = true
         AND f.enabled = true
         AND (o.id = ANY(f.organization_allow_list) OR f.rollout_percent = 100)
     ) THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.audit_log (actor_id, org_id, action, entity, entity_id)
  VALUES (auth.uid(), v_rep.org_id, 'view_overview_metric_claims', 'reports', v_rep.id);

  RETURN QUERY
  WITH base AS (
    SELECT
      rmc.claim_id,
      rmc.claim_line_id,
      rmc.amount,
      CASE WHEN c.claim_number IS NULL THEN NULL ELSE '••' || right(c.claim_number, 4) END AS claim_number,
      c.dos,
      c.payer_id,
      COALESCE(py.name, 'Unknown payer') AS payer_name,
      c.provider_id,
      COALESCE(pr.full_name, 'Unknown provider') AS provider_name,
      cl.cpt,
      COALESCE(cl.charge, c.total_charge, 0)::numeric(12,2) AS billed,
      CASE
        WHEN rmc.claim_line_id IS NOT NULL THEN
          (SELECT ROUND(COALESCE(SUM(m.paid), 0), 2)
           FROM public.remits m
           WHERE m.claim_line_id = rmc.claim_line_id AND m.org_id = v_rep.org_id)
        ELSE
          (SELECT ROUND(COALESCE(SUM(m.paid), 0), 2)
           FROM public.remits m
           JOIN public.claim_lines cl2 ON cl2.id = m.claim_line_id
           WHERE cl2.claim_id = c.id AND m.org_id = v_rep.org_id)
      END AS paid,
      CASE
        WHEN rmc.claim_line_id IS NOT NULL THEN
          (SELECT ROUND(COALESCE(SUM(m.patient_resp), 0) + COALESCE(SUM(
             (SELECT COALESCE(SUM((adj->>'amount')::numeric), 0)
              FROM jsonb_array_elements(COALESCE(m.adjustments, '[]'::jsonb)) adj
              WHERE adj->>'group' = 'CO' AND adj->>'carc' = '45')
           ), 0), 2)
           FROM public.remits m
           WHERE m.claim_line_id = rmc.claim_line_id AND m.org_id = v_rep.org_id)
        ELSE
          (SELECT ROUND(COALESCE(SUM(m.patient_resp), 0) + COALESCE(SUM(
             (SELECT COALESCE(SUM((adj->>'amount')::numeric), 0)
              FROM jsonb_array_elements(COALESCE(m.adjustments, '[]'::jsonb)) adj
              WHERE adj->>'group' = 'CO' AND adj->>'carc' = '45')
           ), 0), 2)
           FROM public.remits m
           JOIN public.claim_lines cl2 ON cl2.id = m.claim_line_id
           WHERE cl2.claim_id = c.id AND m.org_id = v_rep.org_id)
      END AS pr_and_co45,
      CASE
        WHEN rmc.metric_key = 'underpayments' AND rmc.claim_line_id IS NOT NULL THEN
          ROUND(COALESCE(cl.allowed, 0) + rmc.amount, 2)
        ELSE NULL::numeric
      END AS expected,
      COALESCE(c.status, 'submitted') AS status,
      CASE
        WHEN rmc.claim_line_id IS NOT NULL THEN
          (SELECT string_agg(DISTINCT CASE WHEN d.group_code IS NOT NULL THEN d.group_code || '-' || d.carc ELSE d.carc END, ', ')
           FROM public.denials d
           WHERE d.claim_line_id = rmc.claim_line_id AND d.org_id = v_rep.org_id)
        ELSE
          COALESCE(
            (SELECT string_agg(DISTINCT CASE WHEN d.group_code IS NOT NULL THEN d.group_code || '-' || d.carc ELSE d.carc END, ', ')
             FROM public.denials d
             JOIN public.claim_lines cl2 ON cl2.id = d.claim_line_id
             WHERE cl2.claim_id = c.id AND d.org_id = v_rep.org_id),
            (SELECT e.rejection_code
             FROM public.rejection_events e
             WHERE e.claim_id = c.id AND e.org_id = v_rep.org_id AND e.scope = 'claim'
             ORDER BY COALESCE(e.accepted_at, e.resubmitted_at, e.rejected_at, e.submitted_at) DESC NULLS LAST, e.id DESC
             LIMIT 1)
          )
      END AS denial_code,
      CASE WHEN c.patient_hash IS NULL THEN NULL ELSE '••' || right(c.patient_hash, 4) END AS patient_masked
    FROM public.report_metric_claims rmc
    JOIN public.claims c ON c.id = rmc.claim_id AND c.org_id = v_rep.org_id
    LEFT JOIN public.claim_lines cl ON cl.id = rmc.claim_line_id
    LEFT JOIN public.payers py ON py.id = c.payer_id
    LEFT JOIN public.providers pr ON pr.id = c.provider_id
    WHERE rmc.report_id = v_rep.id
      AND rmc.org_id = v_rep.org_id
      AND rmc.metric_key = p_metric
      AND (p_payer IS NULL OR c.payer_id = p_payer)
      AND (p_from IS NULL OR c.dos >= p_from)
      AND (p_to IS NULL OR c.dos <= p_to)
  )
  SELECT
    COUNT(*) OVER()::bigint AS total_count,
    b.claim_id,
    b.claim_line_id,
    b.claim_number,
    b.dos,
    b.payer_id,
    b.payer_name,
    b.provider_id,
    b.provider_name,
    b.cpt,
    b.billed,
    b.expected,
    b.paid,
    ROUND(GREATEST(b.billed - b.paid - b.pr_and_co45, 0), 2) AS balance,
    b.amount,
    b.status,
    b.denial_code,
    b.patient_masked
  FROM base b
  ORDER BY b.dos DESC NULLS LAST, b.claim_id, b.claim_line_id NULLS FIRST
  LIMIT v_lim
  OFFSET v_off;
END $function$;
ALTER FUNCTION public.report_metric_claims_page(uuid,text,integer,integer,uuid,date,date) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.report_metric_claims_page(uuid,text,integer,integer,uuid,date,date) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.report_metric_claims_page(uuid,text,integer,integer,uuid,date,date) TO authenticated;
CREATE OR REPLACE FUNCTION public.report_overview_claims_0189()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_prev_report uuid;
BEGIN
  IF NOT (NEW.payload ? 'overview_v1') THEN
    RETURN NEW;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.organizations WHERE id = NEW.org_id AND is_test = true) THEN
    RETURN NEW;
  END IF;

  SELECT r.id INTO v_prev_report
  FROM public.reports r
  WHERE r.run_id = NEW.run_id
    AND r.id <> NEW.id
    AND EXISTS (SELECT 1 FROM public.report_metric_claims rmc WHERE rmc.report_id = r.id)
  ORDER BY r.version DESC
  LIMIT 1;

  IF v_prev_report IS NOT NULL THEN
    INSERT INTO public.report_metric_claims (report_id, org_id, metric_key, claim_id, claim_line_id, amount)
    SELECT NEW.id, NEW.org_id, rmc.metric_key, rmc.claim_id, rmc.claim_line_id, rmc.amount
    FROM public.report_metric_claims rmc
    WHERE rmc.report_id = v_prev_report;
  ELSE
    PERFORM public._overview_v1_compute(NEW.run_id, NEW.payload, NEW.id, true);
  END IF;

  RETURN NEW;
END $function$;
ALTER FUNCTION public.report_overview_claims_0189() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.report_overview_claims_0189() FROM PUBLIC, anon, authenticated, service_role;
DELETE FROM drizzle.__drizzle_migrations WHERE hash='65c602dd75d9ef382b7ea99a5053de59aaef364238aa486a342d1621ba5ed27e' AND created_at=1797337892601;
COMMIT;
*/
