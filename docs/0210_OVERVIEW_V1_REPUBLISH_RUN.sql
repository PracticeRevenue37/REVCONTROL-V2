-- APPLIED (journal 211). Run forward only; undo is inert inside the final block comment.
BEGIN;
DO $journal$ BEGIN
  IF (SELECT count(*) FROM drizzle.__drizzle_migrations) <> 210 OR (SELECT max(created_at) FROM drizzle.__drizzle_migrations) IS DISTINCT FROM 1798547492601 THEN RAISE EXCEPTION 'STOP: apply 0209 first (210 journal rows)'; END IF;
END $journal$;

-- 0210: overview_v1 on republish, recomputed from the current rows (not copied from the previous version).
-- Base: the bodies as 0195 left them. 0195 removed the is_test restriction from both triggers, so this change applies to
-- every organization those triggers cover today, not only Test organizations. Check that scope before applying.
-- Changes two trigger functions:
--   report_input_snapshot_0187 (BEFORE INSERT): a republish keeps the copied data_reviewed, no_payer_response and
--     appendix_snapshot (unchanged), and recomputes overview_v1 under the same flag rule as a first version. It no longer
--     copies the previous version's overview_v1.
--   report_overview_claims_0189 (AFTER INSERT): each version computes its own metric-claim membership from its own
--     overview. It no longer copies the previous version's rows.
-- Earlier versions are not changed. Requires 0209 applied (journal 210). Nothing is applied by the agent.

DO $preflight$ BEGIN
  IF to_regprocedure('public.report_input_snapshot_0187()') IS NULL OR to_regprocedure('public.report_overview_claims_0189()') IS NULL
     OR to_regprocedure('public._overview_v1_compute(uuid,jsonb,uuid,boolean)') IS NULL THEN RAISE EXCEPTION 'STOP: 0189 functions are missing'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'report_input_snapshot_0187' AND NOT tgisinternal)
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'report_overview_claims_0189' AND NOT tgisinternal) THEN RAISE EXCEPTION 'STOP: 0189 triggers are missing'; END IF;
  IF md5(replace((SELECT prosrc FROM pg_proc WHERE oid = 'public.report_input_snapshot_0187()'::regprocedure), E'\r', '')) IS DISTINCT FROM '2f9b32c2e76a423ff0dd6750f68c15a6' THEN RAISE EXCEPTION 'STOP: report_input_snapshot_0187 is not the 0195 body'; END IF;
  IF md5(replace((SELECT prosrc FROM pg_proc WHERE oid = 'public.report_overview_claims_0189()'::regprocedure), E'\r', '')) IS DISTINCT FROM '9b6b71ab57f1f01d9b88a4b5c44508a3' THEN RAISE EXCEPTION 'STOP: report_overview_claims_0189 is not the 0195 body'; END IF;
END $preflight$;

DO $grants_pre$
DECLARE r record;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('public.report_input_snapshot_0187()', false, false, true),
    ('public.report_overview_claims_0189()', false, false, false),
    ('public._overview_v1_compute(uuid,jsonb,uuid,boolean)', false, false, false)
  ) AS v(sig, anon_x, auth_x, svc_x) LOOP
    IF has_function_privilege('anon', r.sig::regprocedure, 'EXECUTE') IS DISTINCT FROM r.anon_x
       OR has_function_privilege('authenticated', r.sig::regprocedure, 'EXECUTE') IS DISTINCT FROM r.auth_x
       OR has_function_privilege('service_role', r.sig::regprocedure, 'EXECUTE') IS DISTINCT FROM r.svc_x
       OR EXISTS (SELECT 1 FROM pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                   WHERE p.oid = r.sig::regprocedure AND a.grantee = 0 AND a.privilege_type = 'EXECUTE')
    THEN RAISE EXCEPTION 'STOP: grants on % differ from the expected set', r.sig; END IF;
  END LOOP;
END $grants_pre$;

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
    -- 0210: overview_v1 is recomputed from the current rows under the same flag rule as a first version.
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

  -- 0210: this version's metric-claim membership comes from its own recomputed overview (no copy from an earlier version).
  PERFORM public._overview_v1_compute(NEW.run_id, NEW.payload, NEW.id, true);

  RETURN NEW;
END $function$;
DO $grants_post$
DECLARE r record;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('public.report_input_snapshot_0187()', false, false, true),
    ('public.report_overview_claims_0189()', false, false, false),
    ('public._overview_v1_compute(uuid,jsonb,uuid,boolean)', false, false, false)
  ) AS v(sig, anon_x, auth_x, svc_x) LOOP
    IF has_function_privilege('anon', r.sig::regprocedure, 'EXECUTE') IS DISTINCT FROM r.anon_x
       OR has_function_privilege('authenticated', r.sig::regprocedure, 'EXECUTE') IS DISTINCT FROM r.auth_x
       OR has_function_privilege('service_role', r.sig::regprocedure, 'EXECUTE') IS DISTINCT FROM r.svc_x
       OR EXISTS (SELECT 1 FROM pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                   WHERE p.oid = r.sig::regprocedure AND a.grantee = 0 AND a.privilege_type = 'EXECUTE')
    THEN RAISE EXCEPTION 'STOP: grants on % differ from the expected set', r.sig; END IF;
  END LOOP;
END $grants_post$;

INSERT INTO drizzle.__drizzle_migrations(hash,created_at) VALUES ('cbaa59c3ec9559b49cd8cabfd41d2ad2916417c1b0522f99d3ae10d9d27dfece', 1798633892601);
COMMIT;
SELECT count(*) AS journal_rows FROM drizzle.__drizzle_migrations;

/* UNDO: copy only the contents of this comment into a separate SQL-editor run.
BEGIN;
DO $undo_guard$ BEGIN
  IF (SELECT count(*) FROM drizzle.__drizzle_migrations) <> 211 OR (SELECT max(created_at) FROM drizzle.__drizzle_migrations) IS DISTINCT FROM 1798633892601 THEN RAISE EXCEPTION 'STOP: 0210 is not the last journal row (211 rows)'; END IF;
  IF md5(replace((SELECT prosrc FROM pg_proc WHERE oid = 'public.report_input_snapshot_0187()'::regprocedure), E'\r', '')) IS DISTINCT FROM 'cb266ee1d3739006cb3722ac4600bc0d' THEN RAISE EXCEPTION 'STOP: report_input_snapshot_0187 is not the 0210 body'; END IF;
  IF md5(replace((SELECT prosrc FROM pg_proc WHERE oid = 'public.report_overview_claims_0189()'::regprocedure), E'\r', '')) IS DISTINCT FROM 'cd16993d8cce517f0bcdeac13ca822ce' THEN RAISE EXCEPTION 'STOP: report_overview_claims_0189 is not the 0210 body'; END IF;
END $undo_guard$;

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

DELETE FROM drizzle.__drizzle_migrations WHERE hash = 'cbaa59c3ec9559b49cd8cabfd41d2ad2916417c1b0522f99d3ae10d9d27dfece' AND created_at = 1798633892601;
COMMIT;
*/
