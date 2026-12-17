-- NOT A MIGRATION. Not journaled. Refreshes the saved Next step text (findings.fix_recommendation) for the
-- latest published Tier 1 report of Willow Creek TEST only. No dollars, counts, findings or statuses change.
-- Run only after 0204 is applied. Old text stays in the superseded report version until you republish.
-- The value written is the same one score_audit (0178) produces: fix_for(engine, category) with the specialty
-- name substituted from the run's organization. Unlike score_audit, which fills only empty values, this overwrites
-- the saved text on purpose so the refreshed report matches a fresh audit.
--
-- Step 1: run the preview below (read-only). Note finding_rows.
-- Step 2: in the DO block, set v_expected to that finding_rows number.
-- Step 3: run the whole file. Any STOP rolls the transaction back.

-- Step 1 (read-only preview)
SELECT r.id AS report_id, r.run_id, r.version, r.published_at, o.name, o.is_test,
       (SELECT count(*) FROM findings f WHERE f.run_id = r.run_id) AS finding_rows
  FROM reports r
  JOIN organizations o ON o.id = r.org_id
  JOIN audit_runs a ON a.id = r.run_id
 WHERE o.name ILIKE 'Willow Creek%' AND o.is_test = true AND a.tier = 1
   AND r.published_at IS NOT NULL AND r.superseded_at IS NULL AND r.withdrawn_at IS NULL AND r.unpublished_at IS NULL
 ORDER BY r.published_at DESC
 LIMIT 1;

-- Step 3 (single transaction)
BEGIN;
DO $refresh$
DECLARE
  v_expected int := NULL;  -- Step 2: set to the finding_rows value from the preview
  v_run uuid;
  v_org uuid;
  v_name text;
  v_test boolean;
  v_spec text;
  v_rows int;
BEGIN
  IF v_expected IS NULL THEN RAISE EXCEPTION 'STOP: set v_expected to the finding_rows count from the preview'; END IF;
  IF NOT EXISTS (SELECT 1 FROM drizzle.__drizzle_migrations WHERE hash = 'f895067ac5d33e440b88fe441e8871fb9c4a8a3abb5001f788ed17d53f80c3c3' AND created_at = 1798115492601) THEN
    RAISE EXCEPTION 'STOP: apply 0204 first';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.fix_templates WHERE engine = 'hygiene' AND category = '*' AND text = 'Review the flagged claim lines and correct the billing workflow that produced them.') THEN
    RAISE EXCEPTION 'STOP: 0204 fallback text is not present';
  END IF;
  SELECT r.run_id, a.org_id, o.name, o.is_test INTO v_run, v_org, v_name, v_test
    FROM reports r
    JOIN organizations o ON o.id = r.org_id
    JOIN audit_runs a ON a.id = r.run_id
   WHERE o.name ILIKE 'Willow Creek%' AND o.is_test = true AND a.tier = 1
     AND r.published_at IS NOT NULL AND r.superseded_at IS NULL AND r.withdrawn_at IS NULL AND r.unpublished_at IS NULL
   ORDER BY r.published_at DESC
   LIMIT 1;
  IF v_run IS NULL THEN RAISE EXCEPTION 'STOP: no latest published Willow Creek TEST Tier 1 report'; END IF;
  IF v_test IS DISTINCT FROM true OR v_name NOT ILIKE 'Willow Creek%' THEN RAISE EXCEPTION 'STOP: target is not Willow Creek TEST'; END IF;
  -- Same specialty source as score_audit (0178): lower-cased first segment of the organization's specialty, default 'specialty'.
  SELECT lower(coalesce(nullif(btrim(split_part(o.specialty, '/', 1)), ''), 'specialty')) INTO v_spec
    FROM organizations o WHERE o.id = v_org;
  IF v_spec IS NULL THEN RAISE EXCEPTION 'STOP: specialty could not be read for the run organization'; END IF;
  SELECT count(*) INTO v_rows FROM findings WHERE run_id = v_run;
  IF v_rows <> v_expected THEN RAISE EXCEPTION 'STOP: finding rows % differ from expected %', v_rows, v_expected; END IF;
  UPDATE findings
     SET fix_recommendation = replace(public.fix_for(engine, category), 'specialty procedure coding rules', v_spec || ' procedure coding rules')
   WHERE run_id = v_run;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> v_expected THEN RAISE EXCEPTION 'STOP: updated % rows, expected %', v_rows, v_expected; END IF;
END $refresh$;
COMMIT;

-- Step 4: after COMMIT, republish from the admin organization page (see the reply for the exact steps).
