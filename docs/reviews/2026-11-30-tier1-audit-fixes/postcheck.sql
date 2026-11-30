-- Read-only POSTCHECK for 0178_tier1_audit_accuracy_fixes.sql
-- 1. Confirm uploads.accept_real remains false
SELECT key, value FROM public.engine_settings WHERE key = 'uploads.accept_real';

-- 2. Confirm audiology NCCI PTP pairs loaded
SELECT col1, col2, modifier_indicator, effective, version
FROM public.ref_ncci_ptp
WHERE col1 IN ('92557','92570','92550') AND col2 IN ('92552','92553','92555','92556','92567','92568')
ORDER BY col1, col2;

-- 3. Confirm Test practice payer_types & PR-96 denial backfill
SELECT name, payer_type, standard_name FROM public.payers
WHERE org_id = 'a1420113-ad74-4ab1-94ff-d54199bae44e'
  AND name IN ('Medicare Part B', 'Humana Medicare Advantage')
ORDER BY name;

SELECT group_code, carc, category, count(*) AS rows
FROM public.denials
WHERE org_id = 'a1420113-ad74-4ab1-94ff-d54199bae44e' AND (carc = '96' OR carc IS NULL)
GROUP BY 1, 2, 3 ORDER BY 1, 2, 3;

-- 4. Confirm no hardcoded dermatology fallback remains in fix_templates / build_report_payload
SELECT engine, category, text FROM public.fix_templates
WHERE (engine = 'specialty' AND category = '*')
   OR (engine = 'denials' AND category = 'prior_auth')
   OR category IN ('ptp_paid_bundled','dx_procedure_mismatch','unspecified_primary_dx','charge_lag_spike','unresponded_claims')
ORDER BY engine, category;

SELECT p.proname, (pg_get_functiondef(p.oid) ILIKE '%Dermatology procedure coding%') AS has_hardcoded_derm
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.proname IN ('build_report_payload', 'score_audit');

-- 5. Confirm all 9 updated function hashes changed cleanly and no privilege widened
SELECT p.proname, md5(pg_get_functiondef(p.oid)) AS fn_md5, p.proacl
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN ('build_report_payload','engine_denials','engine_hygiene','engine_icd10','engine_ncci','engine_specialty','engine_underpayment','run_opportunity_totals','score_audit')
ORDER BY p.proname;