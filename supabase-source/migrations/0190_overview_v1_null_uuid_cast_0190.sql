-- Migration 0190: Cast untyped NULL claim_line_id values to NULL::uuid inside public._overview_v1_compute.
-- Preserves all engine functions, audit math, RLS policies, ACLs, and historical report payloads.

DO $preflight$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.engine_settings
    WHERE key = 'uploads.accept_real' AND value = 'false'::jsonb
  ) THEN
    RAISE EXCEPTION 'STOP: real uploads are not confirmed OFF';
  END IF;

  IF md5(pg_get_functiondef('public._overview_v1_compute(uuid, jsonb, uuid, boolean)'::regprocedure))
     IS DISTINCT FROM 'f1b16945d72b3eba77da02063c173239' THEN
    RAISE EXCEPTION 'STOP: _overview_v1_compute baseline changed';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_roles
    WHERE rolname = current_user AND rolbypassrls
  ) THEN
    RAISE EXCEPTION 'STOP: migration owner must have BYPASSRLS';
  END IF;
END $preflight$;

CREATE TEMP TABLE _ov0190_engine_guard ON COMMIT DROP AS
  SELECT p.oid, md5(pg_get_functiondef(p.oid)) AS fingerprint
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname LIKE 'engine_%';

CREATE TEMP TABLE _ov0190_payload_guard ON COMMIT DROP AS
  SELECT id, md5(payload::text) AS fingerprint
  FROM public.reports;

CREATE TEMP TABLE _ov0190_policy_guard ON COMMIT DROP AS
  SELECT md5(coalesce(string_agg(p::text, E'\n' ORDER BY p.schemaname, p.tablename, p.policyname), '')) AS fingerprint
  FROM pg_policies p;

CREATE OR REPLACE FUNCTION public._overview_v1_compute(
  p_run uuid,
  p_payload jsonb,
  p_report_id uuid,
  p_write_claims boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  r public.audit_runs;
  v_normal_days integer;
  v_medicaid_days integer;
  v_span_days integer;
  v_total_claims bigint;
  v_total_billed numeric;
  v_adjudicated_cnt bigint;
  v_adjudicated_billed numeric;
  v_clean_cnt bigint;
  v_clean_billed numeric;
  v_rej_cnt bigint;
  v_rej_billed numeric;
  v_rej_open_cnt bigint;
  v_rej_open_billed numeric;
  v_denied_cnt bigint;
  v_denied_lines bigint;
  v_denied_amt numeric;
  v_nr_cnt bigint;
  v_nr_amt numeric;
  v_nc_cnt bigint;
  v_nc_amt numeric;
  v_no_resp_cnt bigint;
  v_no_resp_billed numeric;
  v_denied_open_cnt bigint;
  v_denied_open_billed numeric;
  v_missing_cnt bigint;
  v_missing_billed numeric;
  v_ins_paid numeric;
  v_pat_resp numeric;
  v_co45_usd numeric;
  v_co45_claims bigint;
  v_posted_wo_usd numeric;
  v_total_ar numeric;
  v_open_pat_ar numeric;
  v_ins_ar_only numeric;
  v_pat_paid numeric;
  v_collected numeric;
  v_dar numeric;
  v_writeoff_usd numeric;
  v_writeoff_source text;
  v_writeoff_label text;
  v_coding_lines bigint;
  v_coding_amt numeric;
  v_co4_lines bigint;
  v_co4_amt numeric;
  v_co11_lines bigint;
  v_co11_amt numeric;
  v_co97_lines bigint;
  v_co97_amt numeric;
  v_dl_7d_cnt bigint;
  v_dl_7d_amt numeric;
  v_dl_30d_cnt bigint;
  v_dl_30d_amt numeric;
  v_up_lines bigint;
  v_up_claims bigint;
  v_up_amt numeric;
  v_by_root_cause jsonb;
  v_by_payer jsonb;
  v_recommended_fixes jsonb;
  v_appeals_tracker jsonb;
  v_ar_as_of date;
BEGIN
  SELECT * INTO r FROM public.audit_runs WHERE id = p_run;
  IF r.id IS NULL THEN
    RETURN NULL;
  END IF;

  v_normal_days := public.get_setting('report.no_response_days', 30)::int;
  v_medicaid_days := public.get_setting('report.no_response_medicaid_days', 45)::int;
  v_span_days := GREATEST((r.period_end - r.period_start + 1), 1);

  -- Fix 1: BEFORE and AFTER triggers both execute in the same INSERT transaction.
  DROP TABLE IF EXISTS pg_temp._ov_claims;

  CREATE TEMP TABLE _ov_claims ON COMMIT DROP AS
  WITH period_claims AS (
    SELECT c.id, c.org_id, c.claim_number, c.patient_hash, c.payer_id, c.provider_id,
           c.dos, c.total_charge, c.submitted_at, c.claim_created, c.claim_frequency, c.version_number
    FROM public.claims c
    WHERE c.org_id = r.org_id
      AND c.dos BETWEEN r.period_start AND r.period_end
  ),
  rej_events AS (
    SELECT e.*, f.created_at AS file_created_at,
           COALESCE(e.accepted_at, e.resubmitted_at, e.rejected_at, e.submitted_at, f.created_at) AS event_at
    FROM public.rejection_events e
    JOIN public.files f ON f.id = e.source_file_id AND f.org_id = e.org_id
    WHERE e.org_id = r.org_id
      AND f.status = 'parsed'
      AND COALESCE(e.submitted_at, e.rejected_at, f.created_at)::date BETWEEN r.period_start AND r.period_end
  ),
  rej_latest AS (
    SELECT DISTINCT ON (claim_key_hash) claim_key_hash, claim_id, status
    FROM rej_events
    WHERE scope = 'claim'
    ORDER BY claim_key_hash, event_at DESC, file_created_at DESC, source_row DESC, id DESC
  ),
  remit_by_claim AS (
    SELECT
      cl.claim_id,
      COUNT(m.id) AS remit_count,
      COALESCE(SUM(m.paid), 0) AS ins_paid,
      COALESCE(SUM(m.patient_resp), 0) AS patient_resp,
      COALESCE(SUM(
        (SELECT COALESCE(SUM((adj->>'amount')::numeric), 0)
         FROM jsonb_array_elements(COALESCE(m.adjustments, '[]'::jsonb)) adj
         WHERE adj->>'group' = 'CO' AND adj->>'carc' = '45')
      ), 0) AS co45_amt,
      COALESCE(SUM(
        CASE WHEN COALESCE(m.posting_reason, '') ~* 'write[\s_-]*off'
             THEN COALESCE(m.adjustment_amount, 0) ELSE 0 END
      ), 0) AS posted_wo_amt
    FROM public.claim_lines cl
    JOIN period_claims pc ON pc.id = cl.claim_id
    JOIN public.remits m ON m.claim_line_id = cl.id AND m.org_id = r.org_id
    GROUP BY cl.claim_id
  ),
  denial_by_claim AS (
    SELECT
      x.claim_id,
      COUNT(*) AS denied_lines,
      COALESCE(SUM(x.line_denied), 0) AS denied_amt,
      MIN(x.min_dl) AS earliest_deadline
    FROM (
      SELECT
        cl.claim_id,
        d.claim_line_id,
        MAX(COALESCE(d.denied_amount, cl.charge, 0)) AS line_denied,
        MIN(COALESCE(d.verified_appeal_deadline, d.appeal_deadline)) AS min_dl
      FROM public.denials d
      JOIN public.claim_lines cl ON cl.id = d.claim_line_id
      JOIN period_claims pc ON pc.id = cl.claim_id
      WHERE d.org_id = r.org_id
      GROUP BY cl.claim_id, d.claim_line_id
    ) x
    GROUP BY x.claim_id
  ),
  -- Fix 4 + Correction 2: line-level CARC denial sums per claim using outer x.claim_id.
  line_carc_sums AS (
    SELECT
      x.claim_id,
      COALESCE(SUM(CASE WHEN x.is_nr THEN x.line_denied ELSE 0 END), 0) AS not_recoverable_amt,
      BOOL_OR(x.is_nr) AS has_not_recoverable,
      COALESCE(SUM(CASE WHEN x.is_nc THEN x.line_denied ELSE 0 END), 0) AS not_coverable_amt,
      BOOL_OR(x.is_nc) AS has_not_coverable
    FROM (
      SELECT
        cl.claim_id,
        d.claim_line_id,
        MAX(COALESCE(d.denied_amount, cl.charge, 0)) AS line_denied,
        BOOL_OR(
          d.carc IN ('18', '29', '96', '204')
          OR EXISTS (
            SELECT 1 FROM public.remits m
            WHERE m.claim_line_id = cl.id AND m.org_id = r.org_id
              AND COALESCE(m.posting_reason, '') ~* 'write[\s_-]*off'
          )
        ) AS is_nr,
        BOOL_OR(d.carc = '27') AS is_nc
      FROM public.denials d
      JOIN public.claim_lines cl ON cl.id = d.claim_line_id
      JOIN period_claims pc ON pc.id = cl.claim_id
      WHERE d.org_id = r.org_id
      GROUP BY cl.claim_id, d.claim_line_id
    ) x
    GROUP BY x.claim_id
  ),
  appeal_by_claim AS (
    SELECT DISTINCT cl.claim_id
    FROM public.appeals a
    JOIN public.denials d ON d.id = a.denial_id AND d.org_id = a.org_id
    JOIN public.claim_lines cl ON cl.id = d.claim_line_id
    JOIN period_claims pc ON pc.id = cl.claim_id
    WHERE a.org_id = r.org_id
      AND COALESCE(a.status, '') <> 'cancelled'
  ),
  versions_by_claim AS (
    SELECT cv.claim_id, COUNT(*) AS version_cnt
    FROM public.claim_versions cv
    JOIN period_claims pc ON pc.id = cv.claim_id
    GROUP BY cv.claim_id
  ),
  base AS (
    SELECT
      pc.id AS claim_id,
      pc.payer_id,
      pc.provider_id,
      pc.dos,
      COALESCE(pc.total_charge, 0)::numeric(12,2) AS billed,
      COALESCE(rm.remit_count, 0) > 0 AS has_835,
      COALESCE(rm.ins_paid, 0)::numeric(12,2) AS ins_paid,
      COALESCE(rm.patient_resp, 0)::numeric(12,2) AS patient_resp,
      COALESCE(rm.co45_amt, 0)::numeric(12,2) AS co45_amt,
      COALESCE(rm.posted_wo_amt, 0)::numeric(12,2) AS posted_wo_amt,
      COALESCE(dn.denied_lines, 0)::bigint AS denied_lines,
      COALESCE(dn.denied_amt, 0)::numeric(12,2) AS denied_amt,
      dn.earliest_deadline,
      COALESCE(lcs.has_not_recoverable, false) AS has_not_recoverable,
      COALESCE(lcs.not_recoverable_amt, 0)::numeric(12,2) AS not_recoverable_amt,
      COALESCE(lcs.has_not_coverable, false) AS has_not_coverable,
      COALESCE(lcs.not_coverable_amt, 0)::numeric(12,2) AS not_coverable_amt,
      (rl.claim_id IS NOT NULL) AS was_rejected,
      (rl.claim_id IS NOT NULL AND rl.status IN ('open', 'rejected')) AS is_rejected_open,
      (ap.claim_id IS NOT NULL) AS has_appeal,
      (COALESCE(pc.version_number, 1) > 1
        OR COALESCE(pc.claim_frequency, '1') IN ('7', '8')
        OR COALESCE(vc.version_cnt, 0) > 1) AS is_resubmitted,
      (NOT (COALESCE(rm.remit_count, 0) > 0)
        AND NOT (rl.claim_id IS NOT NULL AND rl.status IN ('open', 'rejected'))
        AND public.report_follow_up_date_0187(pc.submitted_at, pc.claim_created, pc.dos)
            <= r.period_end - CASE WHEN py.payer_type IN ('medicaid', 'medicaid_mco')
                                   THEN v_medicaid_days ELSE v_normal_days END
      ) AS is_no_response
    FROM period_claims pc
    LEFT JOIN public.payers py ON py.id = pc.payer_id
    LEFT JOIN remit_by_claim rm ON rm.claim_id = pc.id
    LEFT JOIN denial_by_claim dn ON dn.claim_id = pc.id
    LEFT JOIN line_carc_sums lcs ON lcs.claim_id = pc.id
    LEFT JOIN rej_latest rl ON rl.claim_id = pc.id
    LEFT JOIN appeal_by_claim ap ON ap.claim_id = pc.id
    LEFT JOIN versions_by_claim vc ON vc.claim_id = pc.id
  )
  SELECT
    b.*,
    (NOT b.is_resubmitted
      AND NOT b.was_rejected
      AND b.denied_lines = 0
      AND b.has_835
      AND GREATEST(b.billed - b.ins_paid - b.patient_resp - b.co45_amt, 0) <= 0.01) AS is_clean,
    (b.denied_lines > 0
      AND b.ins_paid = 0
      AND NOT b.is_resubmitted
      AND NOT b.has_appeal
      AND NOT b.has_not_recoverable
      AND NOT b.has_not_coverable
      AND NOT b.is_no_response
      AND NOT b.is_rejected_open) AS is_denied_open
  FROM base b;

  -- Aggregate claim-level totals from pg_temp._ov_claims
  SELECT
    COUNT(*),
    COALESCE(SUM(billed), 0),
    COUNT(*) FILTER (WHERE has_835),
    COALESCE(SUM(billed) FILTER (WHERE has_835), 0),
    COUNT(*) FILTER (WHERE is_clean),
    COALESCE(SUM(billed) FILTER (WHERE is_clean), 0),
    COUNT(*) FILTER (WHERE was_rejected),
    COALESCE(SUM(billed) FILTER (WHERE was_rejected), 0),
    COUNT(*) FILTER (WHERE is_rejected_open),
    COALESCE(SUM(billed) FILTER (WHERE is_rejected_open), 0),
    COUNT(*) FILTER (WHERE denied_lines > 0),
    COALESCE(SUM(denied_lines), 0),
    COALESCE(SUM(denied_amt), 0),
    COUNT(*) FILTER (WHERE has_not_recoverable),
    COALESCE(SUM(not_recoverable_amt), 0),
    COUNT(*) FILTER (WHERE has_not_coverable),
    COALESCE(SUM(not_coverable_amt), 0),
    COUNT(*) FILTER (WHERE is_no_response),
    COALESCE(SUM(billed) FILTER (WHERE is_no_response), 0),
    COUNT(*) FILTER (WHERE is_denied_open),
    COALESCE(SUM(billed) FILTER (WHERE is_denied_open), 0),
    COUNT(*) FILTER (WHERE is_no_response OR is_denied_open OR is_rejected_open),
    COALESCE(SUM(billed) FILTER (WHERE is_no_response OR is_denied_open OR is_rejected_open), 0),
    COALESCE(SUM(ins_paid), 0),
    COALESCE(SUM(patient_resp), 0),
    COALESCE(SUM(co45_amt), 0),
    COUNT(*) FILTER (WHERE co45_amt > 0),
    COALESCE(SUM(posted_wo_amt), 0),
    COUNT(*) FILTER (WHERE earliest_deadline BETWEEN r.period_end AND r.period_end + 7),
    COALESCE(SUM(denied_amt) FILTER (WHERE earliest_deadline BETWEEN r.period_end AND r.period_end + 7), 0),
    COUNT(*) FILTER (WHERE earliest_deadline BETWEEN r.period_end AND r.period_end + 30),
    COALESCE(SUM(denied_amt) FILTER (WHERE earliest_deadline BETWEEN r.period_end AND r.period_end + 30), 0)
  INTO
    v_total_claims, v_total_billed,
    v_adjudicated_cnt, v_adjudicated_billed,
    v_clean_cnt, v_clean_billed,
    v_rej_cnt, v_rej_billed,
    v_rej_open_cnt, v_rej_open_billed,
    v_denied_cnt, v_denied_lines, v_denied_amt,
    v_nr_cnt, v_nr_amt,
    v_nc_cnt, v_nc_amt,
    v_no_resp_cnt, v_no_resp_billed,
    v_denied_open_cnt, v_denied_open_billed,
    v_missing_cnt, v_missing_billed,
    v_ins_paid, v_pat_resp, v_co45_usd, v_co45_claims, v_posted_wo_usd,
    v_dl_7d_cnt, v_dl_7d_amt, v_dl_30d_cnt, v_dl_30d_amt
  FROM pg_temp._ov_claims;

  -- A/R snapshots as of latest snapshot <= r.period_end
  SELECT MAX(as_of) INTO v_ar_as_of
  FROM public.ar_snapshots
  WHERE org_id = r.org_id AND as_of <= r.period_end;

  SELECT
    COALESCE(SUM(s.balance), 0),
    COALESCE(SUM(s.balance) FILTER (WHERE py.payer_type = 'self_pay'), 0)
  INTO v_total_ar, v_open_pat_ar
  FROM public.ar_snapshots s
  LEFT JOIN public.payers py ON py.id = s.payer_id
  WHERE s.org_id = r.org_id AND s.as_of = v_ar_as_of;

  IF v_open_pat_ar = 0 THEN
    SELECT COALESCE(SUM(p.balance), 0) INTO v_open_pat_ar
    FROM public.patient_ar_snapshots p
    WHERE p.org_id = r.org_id
      AND p.as_of = (SELECT MAX(as_of) FROM public.patient_ar_snapshots WHERE org_id = r.org_id AND as_of <= r.period_end);
  END IF;

  v_ins_ar_only := GREATEST(v_total_ar - v_open_pat_ar, 0);
  v_pat_paid := GREATEST(v_pat_resp - v_open_pat_ar, 0);
  v_collected := ROUND(v_ins_paid + v_pat_paid, 2);
  v_dar := CASE WHEN v_total_billed > 0 THEN ROUND(v_total_ar / (v_total_billed / v_span_days), 1) ELSE 0 END;

  IF v_posted_wo_usd > 0 THEN
    v_writeoff_source := 'posted';
    v_writeoff_usd := ROUND(v_posted_wo_usd, 2);
    v_writeoff_label := 'Posted write-offs';
  ELSE
    v_writeoff_source := 'ar_reconciliation';
    v_writeoff_usd := ROUND(GREATEST(v_total_billed - v_ins_paid - v_pat_resp - v_co45_usd - v_ins_ar_only, 0), 2);
    v_writeoff_label := 'A/R reconciliation write-off';
  END IF;

  -- Coding review lines (CO-4, CO-11, CO-97)
  WITH coding_lines AS (
    SELECT
      cl.claim_id,
      d.claim_line_id,
      MAX(COALESCE(d.denied_amount, cl.charge, 0)) AS line_denied,
      BOOL_OR(d.carc = '4') AS is_co4,
      BOOL_OR(d.carc = '11') AS is_co11,
      BOOL_OR(d.carc = '97') AS is_co97
    FROM public.denials d
    JOIN public.claim_lines cl ON cl.id = d.claim_line_id
    JOIN pg_temp._ov_claims oc ON oc.claim_id = cl.claim_id
    WHERE d.org_id = r.org_id
      AND d.group_code = 'CO'
      AND d.carc IN ('4', '11', '97')
    GROUP BY cl.claim_id, d.claim_line_id
  )
  SELECT
    COUNT(*),
    COALESCE(SUM(line_denied), 0),
    COUNT(*) FILTER (WHERE is_co4),
    COALESCE(SUM(line_denied) FILTER (WHERE is_co4), 0),
    COUNT(*) FILTER (WHERE is_co11),
    COALESCE(SUM(line_denied) FILTER (WHERE is_co11), 0),
    COUNT(*) FILTER (WHERE is_co97),
    COALESCE(SUM(line_denied) FILTER (WHERE is_co97), 0)
  INTO
    v_coding_lines, v_coding_amt,
    v_co4_lines, v_co4_amt,
    v_co11_lines, v_co11_amt,
    v_co97_lines, v_co97_amt
  FROM coding_lines;

  -- Underpayments from recorded engine findings
  WITH up_lines AS (
    SELECT DISTINCT ON (cl.id)
      cl.claim_id,
      cl.id AS claim_line_id,
      ROUND(GREATEST((d->>'e')::numeric - COALESCE(cl.allowed, 0), 0), 2) AS variance
    FROM public.findings f
    CROSS JOIN LATERAL jsonb_array_elements(COALESCE(f.evidence->'line_detail', '[]'::jsonb)) d
    JOIN public.claim_lines cl ON cl.id = (d->>'id')::uuid
    WHERE f.run_id = p_run
      AND f.org_id = r.org_id
      AND f.engine = 'underpayment'
      AND f.status <> 'qa_rejected'
    ORDER BY cl.id
  )
  SELECT COUNT(*), COUNT(DISTINCT claim_id), COALESCE(SUM(variance), 0)
  INTO v_up_lines, v_up_claims, v_up_amt
  FROM up_lines;

  -- Denials by root cause (line-level)
  WITH cat_lines AS (
    SELECT
      COALESCE(NULLIF(btrim(d.category), ''), 'other') AS category,
      cl.claim_id,
      d.claim_line_id,
      MAX(COALESCE(d.denied_amount, cl.charge, 0)) AS line_denied
    FROM public.denials d
    JOIN public.claim_lines cl ON cl.id = d.claim_line_id
    JOIN pg_temp._ov_claims oc ON oc.claim_id = cl.claim_id
    WHERE d.org_id = r.org_id
    GROUP BY COALESCE(NULLIF(btrim(d.category), ''), 'other'), cl.claim_id, d.claim_line_id
  ),
  cat_agg AS (
    SELECT
      category,
      'denial_cat:' || category AS metric_key,
      COUNT(*) AS lines,
      COUNT(DISTINCT claim_id) AS claims,
      ROUND(COALESCE(SUM(line_denied), 0), 2) AS amount_usd
    FROM cat_lines
    GROUP BY category
  )
  SELECT COALESCE(jsonb_agg(to_jsonb(cat_agg) ORDER BY amount_usd DESC, category), '[]'::jsonb)
  INTO v_by_root_cause
  FROM cat_agg;

  -- Denials & underpayments by payer (line-level)
  WITH payer_denied AS (
    SELECT
      oc.payer_id,
      cl.claim_id,
      d.claim_line_id,
      MAX(COALESCE(d.denied_amount, cl.charge, 0)) AS line_denied
    FROM public.denials d
    JOIN public.claim_lines cl ON cl.id = d.claim_line_id
    JOIN pg_temp._ov_claims oc ON oc.claim_id = cl.claim_id
    WHERE d.org_id = r.org_id
    GROUP BY oc.payer_id, cl.claim_id, d.claim_line_id
  ),
  payer_up AS (
    SELECT DISTINCT ON (cl.id)
      c.payer_id,
      cl.id AS claim_line_id,
      ROUND(GREATEST((d->>'e')::numeric - COALESCE(cl.allowed, 0), 0), 2) AS variance
    FROM public.findings f
    CROSS JOIN LATERAL jsonb_array_elements(COALESCE(f.evidence->'line_detail', '[]'::jsonb)) d
    JOIN public.claim_lines cl ON cl.id = (d->>'id')::uuid
    JOIN public.claims c ON c.id = cl.claim_id
    WHERE f.run_id = p_run
      AND f.org_id = r.org_id
      AND f.engine = 'underpayment'
      AND f.status <> 'qa_rejected'
    ORDER BY cl.id
  ),
  payer_ids AS (
    SELECT DISTINCT payer_id FROM payer_denied
    UNION
    SELECT DISTINCT payer_id FROM payer_up
  ),
  payer_agg AS (
    SELECT
      pi.payer_id,
      COALESCE(py.name, 'Unknown payer') AS payer_name,
      'denial_payer:' || COALESCE(pi.payer_id::text, 'unknown') AS metric_key,
      COALESCE((SELECT COUNT(DISTINCT pd.claim_id) FROM payer_denied pd WHERE pd.payer_id IS NOT DISTINCT FROM pi.payer_id), 0) AS denied_claims,
      COALESCE((SELECT COUNT(*) FROM payer_denied pd WHERE pd.payer_id IS NOT DISTINCT FROM pi.payer_id), 0) AS denied_lines,
      ROUND(COALESCE((SELECT SUM(pd.line_denied) FROM payer_denied pd WHERE pd.payer_id IS NOT DISTINCT FROM pi.payer_id), 0), 2) AS denied_usd,
      COALESCE((SELECT COUNT(*) FROM payer_up pu WHERE pu.payer_id IS NOT DISTINCT FROM pi.payer_id), 0) AS underpaid_lines,
      ROUND(COALESCE((SELECT SUM(pu.variance) FROM payer_up pu WHERE pu.payer_id IS NOT DISTINCT FROM pi.payer_id), 0), 2) AS underpaid_usd
    FROM payer_ids pi
    LEFT JOIN public.payers py ON py.id = pi.payer_id
  )
  SELECT COALESCE(jsonb_agg(to_jsonb(payer_agg) ORDER BY denied_usd DESC, underpaid_usd DESC, payer_name), '[]'::jsonb)
  INTO v_by_payer
  FROM payer_agg;

  -- Recommended fixes queue (PHI-free metadata only: never detail or evidence)
  SELECT COALESCE(jsonb_agg(to_jsonb(q)), '[]'::jsonb)
  INTO v_recommended_fixes
  FROM (
    SELECT
      f.id,
      f.engine,
      f.category,
      f.severity::text AS severity,
      f.title,
      f.fix_recommendation,
      ROUND(COALESCE(f.dollar_impact, 0), 2) AS dollar_impact,
      f.priority_score
    FROM public.findings f
    WHERE f.run_id = p_run
      AND f.org_id = r.org_id
      AND f.status <> 'qa_rejected'
      AND COALESCE(f.fix_recommendation, '') <> ''
    ORDER BY COALESCE(f.dollar_impact, 0) DESC, COALESCE(f.priority_score, 0) DESC, f.id
    LIMIT 15
  ) q;

  -- Appeals tracker counts & dollars
  SELECT jsonb_build_object(
    'total', COUNT(*),
    'draft', COUNT(*) FILTER (WHERE a.status = 'draft'),
    'sent', COUNT(*) FILTER (WHERE a.status = 'sent'),
    'pending', COUNT(*) FILTER (WHERE a.status = 'pending'),
    'won', COUNT(*) FILTER (WHERE a.status = 'won'),
    'lost', COUNT(*) FILTER (WHERE a.status = 'lost'),
    'closed', COUNT(*) FILTER (WHERE a.status IN ('won', 'lost', 'closed')),
    'recovered_usd', ROUND(COALESCE(SUM(a.recovered_amount), 0), 2)
  )
  INTO v_appeals_tracker
  FROM public.appeals a
  WHERE a.org_id = r.org_id
    AND COALESCE(a.status, '') <> 'cancelled';

  -- Populate frozen drill-down membership rows when called from AFTER INSERT trigger
  IF p_write_claims IS TRUE AND p_report_id IS NOT NULL THEN
    DELETE FROM public.report_metric_claims WHERE report_id = p_report_id;

    INSERT INTO public.report_metric_claims (report_id, org_id, metric_key, claim_id, claim_line_id, amount)
    SELECT p_report_id, r.org_id, 'all_claims', claim_id, NULL::uuid, billed FROM pg_temp._ov_claims
    UNION ALL
    SELECT p_report_id, r.org_id, 'adjudicated_claims', claim_id, NULL::uuid, billed FROM pg_temp._ov_claims WHERE has_835
    UNION ALL
    SELECT p_report_id, r.org_id, 'clean_claims', claim_id, NULL::uuid, billed FROM pg_temp._ov_claims WHERE is_clean
    UNION ALL
    SELECT p_report_id, r.org_id, 'rejected_claims', claim_id, NULL::uuid, billed FROM pg_temp._ov_claims WHERE was_rejected
    UNION ALL
    SELECT p_report_id, r.org_id, 'rejected_open', claim_id, NULL::uuid, billed FROM pg_temp._ov_claims WHERE is_rejected_open
    UNION ALL
    SELECT p_report_id, r.org_id, 'denied_claims', claim_id, NULL::uuid, denied_amt FROM pg_temp._ov_claims WHERE denied_lines > 0
    UNION ALL
    SELECT p_report_id, r.org_id, 'not_recoverable', claim_id, NULL::uuid, not_recoverable_amt FROM pg_temp._ov_claims WHERE has_not_recoverable
    UNION ALL
    SELECT p_report_id, r.org_id, 'not_coverable', claim_id, NULL::uuid, not_coverable_amt FROM pg_temp._ov_claims WHERE has_not_coverable
    UNION ALL
    SELECT p_report_id, r.org_id, 'missing_no_response', claim_id, NULL::uuid, billed FROM pg_temp._ov_claims WHERE is_no_response
    UNION ALL
    SELECT p_report_id, r.org_id, 'missing_denied_open', claim_id, NULL::uuid, billed FROM pg_temp._ov_claims WHERE is_denied_open
    UNION ALL
    SELECT p_report_id, r.org_id, 'missing_payments', claim_id, NULL::uuid, billed FROM pg_temp._ov_claims WHERE is_no_response OR is_denied_open OR is_rejected_open
    UNION ALL
    SELECT p_report_id, r.org_id, 'adjustments_co45', claim_id, NULL::uuid, co45_amt FROM pg_temp._ov_claims WHERE co45_amt > 0
    UNION ALL
    SELECT p_report_id, r.org_id, 'deadlines_7d', claim_id, NULL::uuid, denied_amt FROM pg_temp._ov_claims WHERE earliest_deadline BETWEEN r.period_end AND r.period_end + 7
    UNION ALL
    SELECT p_report_id, r.org_id, 'deadlines_30d', claim_id, NULL::uuid, denied_amt FROM pg_temp._ov_claims WHERE earliest_deadline BETWEEN r.period_end AND r.period_end + 30;

    -- Line-level denied_lines
    INSERT INTO public.report_metric_claims (report_id, org_id, metric_key, claim_id, claim_line_id, amount)
    SELECT p_report_id, r.org_id, 'denied_lines', cl.claim_id, d.claim_line_id,
           ROUND(MAX(COALESCE(d.denied_amount, cl.charge, 0)), 2)
    FROM public.denials d
    JOIN public.claim_lines cl ON cl.id = d.claim_line_id
    JOIN pg_temp._ov_claims oc ON oc.claim_id = cl.claim_id
    WHERE d.org_id = r.org_id
    GROUP BY cl.claim_id, d.claim_line_id;

    -- Line-level coding_review + CO-4 / CO-11 / CO-97
    WITH cl_coding AS (
      SELECT cl.claim_id, d.claim_line_id,
             ROUND(MAX(COALESCE(d.denied_amount, cl.charge, 0)), 2) AS line_denied,
             BOOL_OR(d.carc = '4') AS is_co4,
             BOOL_OR(d.carc = '11') AS is_co11,
             BOOL_OR(d.carc = '97') AS is_co97
      FROM public.denials d
      JOIN public.claim_lines cl ON cl.id = d.claim_line_id
      JOIN pg_temp._ov_claims oc ON oc.claim_id = cl.claim_id
      WHERE d.org_id = r.org_id
        AND d.group_code = 'CO'
        AND d.carc IN ('4', '11', '97')
      GROUP BY cl.claim_id, d.claim_line_id
    )
    INSERT INTO public.report_metric_claims (report_id, org_id, metric_key, claim_id, claim_line_id, amount)
    SELECT p_report_id, r.org_id, 'coding_review', claim_id, claim_line_id, line_denied FROM cl_coding
    UNION ALL
    SELECT p_report_id, r.org_id, 'coding_co4', claim_id, claim_line_id, line_denied FROM cl_coding WHERE is_co4
    UNION ALL
    SELECT p_report_id, r.org_id, 'coding_co11', claim_id, claim_line_id, line_denied FROM cl_coding WHERE is_co11
    UNION ALL
    SELECT p_report_id, r.org_id, 'coding_co97', claim_id, claim_line_id, line_denied FROM cl_coding WHERE is_co97;

    -- Line-level underpayments
    INSERT INTO public.report_metric_claims (report_id, org_id, metric_key, claim_id, claim_line_id, amount)
    SELECT DISTINCT ON (cl.id)
      p_report_id, r.org_id, 'underpayments', cl.claim_id, cl.id,
      ROUND(GREATEST((d->>'e')::numeric - COALESCE(cl.allowed, 0), 0), 2)
    FROM public.findings f
    CROSS JOIN LATERAL jsonb_array_elements(COALESCE(f.evidence->'line_detail', '[]'::jsonb)) d
    JOIN public.claim_lines cl ON cl.id = (d->>'id')::uuid
    WHERE f.run_id = p_run
      AND f.org_id = r.org_id
      AND f.engine = 'underpayment'
      AND f.status <> 'qa_rejected'
    ORDER BY cl.id;

    -- Line-level denial categories
    INSERT INTO public.report_metric_claims (report_id, org_id, metric_key, claim_id, claim_line_id, amount)
    SELECT p_report_id, r.org_id,
           'denial_cat:' || COALESCE(NULLIF(btrim(d.category), ''), 'other'),
           cl.claim_id, d.claim_line_id,
           ROUND(MAX(COALESCE(d.denied_amount, cl.charge, 0)), 2)
    FROM public.denials d
    JOIN public.claim_lines cl ON cl.id = d.claim_line_id
    JOIN pg_temp._ov_claims oc ON oc.claim_id = cl.claim_id
    WHERE d.org_id = r.org_id
    GROUP BY COALESCE(NULLIF(btrim(d.category), ''), 'other'), cl.claim_id, d.claim_line_id;

    -- Line-level denials by payer
    INSERT INTO public.report_metric_claims (report_id, org_id, metric_key, claim_id, claim_line_id, amount)
    SELECT p_report_id, r.org_id,
           'denial_payer:' || COALESCE(oc.payer_id::text, 'unknown'),
           cl.claim_id, d.claim_line_id,
           ROUND(MAX(COALESCE(d.denied_amount, cl.charge, 0)), 2)
    FROM public.denials d
    JOIN public.claim_lines cl ON cl.id = d.claim_line_id
    JOIN pg_temp._ov_claims oc ON oc.claim_id = cl.claim_id
    WHERE d.org_id = r.org_id
    GROUP BY oc.payer_id, cl.claim_id, d.claim_line_id;
  END IF;

  RETURN jsonb_build_object(
    'version', 1,
    'as_of', r.period_end,
    'period_start', r.period_start,
    'period_end', r.period_end,
    'span_days', v_span_days,
    'totals', jsonb_build_object(
      'claims', v_total_claims,
      'billed_usd', ROUND(v_total_billed, 2),
      'adjudicated_claims', v_adjudicated_cnt,
      'adjudicated_billed_usd', ROUND(v_adjudicated_billed, 2)
    ),
    'clean_claim', jsonb_build_object(
      'metric_key', 'clean_claims',
      'rate_pct', CASE WHEN v_total_claims > 0 THEN ROUND(v_clean_cnt * 100.0 / v_total_claims, 1) ELSE 0 END,
      'claims', v_clean_cnt,
      'denominator', v_total_claims,
      'billed_usd', ROUND(v_clean_billed, 2)
    ),
    'rejection', jsonb_build_object(
      'metric_key', 'rejected_claims',
      'open_metric_key', 'rejected_open',
      'rate_pct', CASE WHEN v_total_claims > 0 THEN ROUND(v_rej_cnt * 100.0 / v_total_claims, 2) ELSE 0 END,
      'claims', v_rej_cnt,
      'denominator', v_total_claims,
      'billed_usd', ROUND(v_rej_billed, 2),
      'open_claims', v_rej_open_cnt,
      'open_billed_usd', ROUND(v_rej_open_billed, 2)
    ),
    'denial', jsonb_build_object(
      'metric_key', 'denied_claims',
      'lines_metric_key', 'denied_lines',
      'rate_pct', CASE WHEN v_adjudicated_cnt > 0 THEN ROUND(v_denied_cnt * 100.0 / v_adjudicated_cnt, 1) ELSE 0 END,
      'claims', v_denied_cnt,
      'denominator', v_adjudicated_cnt,
      'lines', v_denied_lines,
      'amount_usd', ROUND(v_denied_amt, 2)
    ),
    'pc_ratio', jsonb_build_object(
      'rate_pct', CASE WHEN v_total_billed > 0 THEN ROUND(v_collected * 100.0 / v_total_billed, 1) ELSE 0 END,
      'collected_usd', v_collected,
      'billed_usd', ROUND(v_total_billed, 2),
      'ins_paid_usd', ROUND(v_ins_paid, 2),
      'patient_resp_usd', ROUND(v_pat_resp, 2),
      'open_patient_ar_usd', ROUND(v_open_pat_ar, 2),
      'patient_paid_usd', ROUND(v_pat_paid, 2)
    ),
    'days_in_ar', jsonb_build_object(
      'days', v_dar,
      'total_ar_usd', ROUND(v_total_ar, 2),
      'ins_ar_usd', ROUND(v_ins_ar_only, 2),
      'patient_ar_usd', ROUND(v_open_pat_ar, 2),
      'as_of', v_ar_as_of,
      'span_days', v_span_days
    ),
    'adjustments', jsonb_build_object(
      'co45_metric_key', 'adjustments_co45',
      'total_usd', ROUND(v_co45_usd + v_writeoff_usd, 2),
      'co45_usd', ROUND(v_co45_usd, 2),
      'co45_claims', v_co45_claims,
      'writeoff_usd', v_writeoff_usd,
      'writeoff_source', v_writeoff_source,
      'writeoff_label', v_writeoff_label
    ),
    'underpayments', jsonb_build_object(
      'metric_key', 'underpayments',
      'lines', v_up_lines,
      'claims', v_up_claims,
      'amount_usd', ROUND(v_up_amt, 2)
    ),
    'not_recoverable', jsonb_build_object(
      'metric_key', 'not_recoverable',
      'claims', v_nr_cnt,
      'amount_usd', ROUND(v_nr_amt, 2)
    ),
    'not_coverable', jsonb_build_object(
      'metric_key', 'not_coverable',
      'claims', v_nc_cnt,
      'amount_usd', ROUND(v_nc_amt, 2)
    ),
    'missing_payments', jsonb_build_object(
      'metric_key', 'missing_payments',
      'claims', v_missing_cnt,
      'amount_usd', ROUND(v_missing_billed, 2),
      'no_response', jsonb_build_object(
        'metric_key', 'missing_no_response',
        'claims', v_no_resp_cnt,
        'amount_usd', ROUND(v_no_resp_billed, 2)
      ),
      'denied_open', jsonb_build_object(
        'metric_key', 'missing_denied_open',
        'claims', v_denied_open_cnt,
        'amount_usd', ROUND(v_denied_open_billed, 2)
      ),
      'rejected_open', jsonb_build_object(
        'metric_key', 'rejected_open',
        'claims', v_rej_open_cnt,
        'amount_usd', ROUND(v_rej_open_billed, 2)
      )
    ),
    'coding_review', jsonb_build_object(
      'metric_key', 'coding_review',
      'lines', v_coding_lines,
      'amount_usd', ROUND(v_coding_amt, 2),
      'co4_lines', v_co4_lines,
      'co4_amount_usd', ROUND(v_co4_amt, 2),
      'co11_lines', v_co11_lines,
      'co11_amount_usd', ROUND(v_co11_amt, 2),
      'co97_lines', v_co97_lines,
      'co97_amount_usd', ROUND(v_co97_amt, 2)
    ),
    'deadlines', jsonb_build_object(
      'as_of', r.period_end,
      'within_7d', jsonb_build_object(
        'metric_key', 'deadlines_7d',
        'claims', v_dl_7d_cnt,
        'amount_usd', ROUND(v_dl_7d_amt, 2)
      ),
      'within_30d', jsonb_build_object(
        'metric_key', 'deadlines_30d',
        'claims', v_dl_30d_cnt,
        'amount_usd', ROUND(v_dl_30d_amt, 2)
      )
    ),
    'denials_by_root_cause', v_by_root_cause,
    'by_payer', v_by_payer,
    'recommended_fixes', v_recommended_fixes,
    'appeals_tracker', v_appeals_tracker
  );
END $function$;

REVOKE ALL ON FUNCTION public._overview_v1_compute(uuid, jsonb, uuid, boolean) FROM PUBLIC, anon, authenticated, service_role;

DO $postcheck$
BEGIN
  IF EXISTS (
    SELECT 1 FROM _ov0190_engine_guard g
    WHERE md5(pg_get_functiondef(g.oid)) <> g.fingerprint
  ) THEN
    RAISE EXCEPTION 'STOP: engine definition changed';
  END IF;

  IF EXISTS (
    SELECT 1 FROM _ov0190_payload_guard g
    JOIN public.reports r USING (id)
    WHERE md5(r.payload::text) <> g.fingerprint
  ) THEN
    RAISE EXCEPTION 'STOP: historical report payload changed';
  END IF;

  IF (SELECT md5(coalesce(string_agg(p::text, E'\n' ORDER BY p.schemaname, p.tablename, p.policyname), ''))
      FROM pg_policies p)
     IS DISTINCT FROM (SELECT fingerprint FROM _ov0190_policy_guard) THEN
    RAISE EXCEPTION 'STOP: existing RLS policies changed';
  END IF;

  IF has_function_privilege('anon', 'public._overview_v1_compute(uuid,jsonb,uuid,boolean)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public._overview_v1_compute(uuid,jsonb,uuid,boolean)', 'EXECUTE')
     OR has_function_privilege('service_role', 'public._overview_v1_compute(uuid,jsonb,uuid,boolean)', 'EXECUTE') THEN
    RAISE EXCEPTION 'STOP: _overview_v1_compute EXECUTE is exposed';
  END IF;
END $postcheck$;

DO $audit$
DECLARE
  v_row public.audit_log;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid = 'public.audit_log'::regclass
      AND tgname = 'audit_chain_insert'
      AND tgenabled = 'O'
  ) THEN
    RAISE EXCEPTION 'STOP: audit_chain_insert trigger is not enabled';
  END IF;

  INSERT INTO public.audit_log (actor_id, org_id, action, entity)
  VALUES (NULL, NULL, 'migration_0190_overview_v1_uuid_cast', 'functions')
  RETURNING * INTO v_row;

  IF v_row.previous_hash IS NULL
     OR v_row.row_hash IS NULL
     OR v_row.row_hash IS DISTINCT FROM public.audit_row_hash(v_row, v_row.previous_hash) THEN
    RAISE EXCEPTION 'STOP: audit_log hash chain verification failed on row %', v_row.id;
  END IF;
END $audit$;