-- APPLIED (journal 212). Run forward only; undo is inert inside the final block comment.
BEGIN;
DO $journal$ BEGIN
  IF (SELECT count(*) FROM drizzle.__drizzle_migrations) <> 211 OR (SELECT max(created_at) FROM drizzle.__drizzle_migrations) IS DISTINCT FROM 1798633892601 THEN RAISE EXCEPTION 'STOP: apply 0210 first (211 journal rows)'; END IF;
END $journal$;

-- 0211: one read-only SQL aggregate for the narrative's claim-level denial counts (service role only).
-- Same rule as data_reviewed in report_input_snapshot_0187 (0210 body): a claim is in the period when its dos falls
-- between the run's period_start and period_end for the run's organization; a claim is denied when any of its lines has
-- a denial row in that organization. Fully denied: every line denied. Partially denied: some but not all lines denied.
-- Returns NULL when the run does not exist or has no period. Nothing is written. The report trigger is not changed.
-- Requires 0210 applied (journal 211). Nothing is applied by the agent.

DO $preflight$ BEGIN
  IF to_regprocedure('public.report_denial_counts_0211(uuid)') IS NOT NULL THEN RAISE EXCEPTION 'STOP: report_denial_counts_0211 already exists'; END IF;
  IF to_regclass('public.audit_runs') IS NULL OR to_regclass('public.claims') IS NULL
     OR to_regclass('public.claim_lines') IS NULL OR to_regclass('public.denials') IS NULL THEN RAISE EXCEPTION 'STOP: tables for the denial counts are missing'; END IF;
  IF md5(replace((SELECT prosrc FROM pg_proc WHERE oid = 'public.report_input_snapshot_0187()'::regprocedure), E'\r', '')) IS DISTINCT FROM 'cb266ee1d3739006cb3722ac4600bc0d' THEN RAISE EXCEPTION 'STOP: report_input_snapshot_0187 is not the 0210 body (the count rule may have drifted)'; END IF;
  IF md5(replace((SELECT prosrc FROM pg_proc WHERE oid = 'public.report_overview_claims_0189()'::regprocedure), E'\r', '')) IS DISTINCT FROM 'cd16993d8cce517f0bcdeac13ca822ce' THEN RAISE EXCEPTION 'STOP: report_overview_claims_0189 is not the 0210 body'; END IF;
END $preflight$;

CREATE OR REPLACE FUNCTION public.report_denial_counts_0211(p_run_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
DECLARE
  r public.audit_runs;
  v_counts jsonb;
BEGIN
  SELECT * INTO r FROM public.audit_runs WHERE id = p_run_id;
  IF r.id IS NULL OR r.period_start IS NULL OR r.period_end IS NULL THEN
    RETURN NULL;
  END IF;

  WITH period_claims AS (
    SELECT c.id FROM public.claims c WHERE c.org_id = r.org_id AND c.dos BETWEEN r.period_start AND r.period_end
  ), per_claim AS (
    SELECT c.id, count(cl.id) lines,
           count(cl.id) FILTER (WHERE EXISTS (SELECT 1 FROM public.denials d WHERE d.claim_line_id = cl.id AND d.org_id = r.org_id)) denied
    FROM period_claims c LEFT JOIN public.claim_lines cl ON cl.claim_id = c.id GROUP BY c.id
  )
  SELECT jsonb_build_object(
    'claims', count(*),
    'lines', coalesce(sum(lines), 0),
    'denied_claims', count(*) FILTER (WHERE denied > 0),
    'fully_denied', count(*) FILTER (WHERE denied > 0 AND denied = lines),
    'partially_denied', count(*) FILTER (WHERE denied > 0 AND denied < lines)
  ) INTO v_counts FROM per_claim;

  RETURN v_counts;
END
$function$;

DO $grants$ BEGIN
  REVOKE ALL ON FUNCTION public.report_denial_counts_0211(uuid) FROM PUBLIC, anon, authenticated;
  GRANT EXECUTE ON FUNCTION public.report_denial_counts_0211(uuid) TO service_role;
END $grants$;

DO $grants_post$
DECLARE r record;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('anon', false), ('authenticated', false), ('service_role', true)
  ) AS v(role_name, expected) LOOP
    IF has_function_privilege(r.role_name, 'public.report_denial_counts_0211(uuid)'::regprocedure, 'EXECUTE') IS DISTINCT FROM r.expected
    THEN RAISE EXCEPTION 'STOP: execute for % differs from the expected set', r.role_name; END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
             WHERE p.oid = 'public.report_denial_counts_0211(uuid)'::regprocedure AND a.grantee = 0 AND a.privilege_type = 'EXECUTE')
  THEN RAISE EXCEPTION 'STOP: PUBLIC can execute report_denial_counts_0211'; END IF;
END $grants_post$;

INSERT INTO drizzle.__drizzle_migrations(hash,created_at) VALUES ('8d0b6d41547b750936c2a015d4139a554d15e64d66a8ff7f162f4e1b091815e9', 1798720292601);
COMMIT;
SELECT count(*) AS journal_rows FROM drizzle.__drizzle_migrations;

/* UNDO: copy only the contents of this comment into a separate SQL-editor run.
BEGIN;
DO $undo_guard$ BEGIN
  IF (SELECT count(*) FROM drizzle.__drizzle_migrations) <> 212 OR (SELECT max(created_at) FROM drizzle.__drizzle_migrations) IS DISTINCT FROM 1798720292601 THEN RAISE EXCEPTION 'STOP: 0211 is not the last journal row (212 rows)'; END IF;
  IF md5(replace((SELECT prosrc FROM pg_proc WHERE oid = 'public.report_denial_counts_0211(uuid)'::regprocedure), E'\r', '')) IS DISTINCT FROM '525d6697ddc2a9957b91b6a4bbe121ce' THEN RAISE EXCEPTION 'STOP: report_denial_counts_0211 is not the 0211 body'; END IF;
END $undo_guard$;

DROP FUNCTION public.report_denial_counts_0211(uuid);

DELETE FROM drizzle.__drizzle_migrations WHERE hash = '8d0b6d41547b750936c2a015d4139a554d15e64d66a8ff7f162f4e1b091815e9' AND created_at = 1798720292601;
COMMIT;
*/
