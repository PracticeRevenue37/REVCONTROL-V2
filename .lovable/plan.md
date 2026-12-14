# Remove all test practices before the production PHI key switch

Nothing has been changed. All figures below come from read-only queries today.

## 1. Non-internal organizations (no PHI)

| Name | is_test | Created | Users |
|---|---|---|---|
| Cedar Grove Family Medicine (TEST) | true | 2026-12-11 | 1 (practice owner) |

Kept: "Internal team" (1 user, your admin profile) and "Removed users (no access)" (0 users). There is no non-test practice. Sign-in accounts: 2 (you and the Cedar Grove owner).

Cedar Grove rows today: 2,644 report metric claims, 987 contract calculations, 444 claim lines, 369 remits, 307 claims, 134 recovery ledger, 112 findings, 51 fee schedule, 48 job runs, 40 denials, 36 engine jobs + 36 attempts, 20 files, 20 A/R snapshots, 6 queued emails, 6 staff roster, 4 payers, 4 CRM log, 3 runs, 3 reports, 3 providers, 3 report view receipts, 3 conversion events, 1 BAA agreement + 1 acceptance detail, 1 location, 1 questionnaire, 1 upload batch, 1 server error. Storage: 21 objects, all in bucket `uploads` under folder `acc89913-e7ce-4a86-9874-594014059057`. All 3 runs are complete.

## 2. What the app already has

- `purge_org_phi(org, reason)`: the app's own purge. Removes claims, claim lines, remits, denials, files, chart notes, sample encounters, A/R snapshots, CPT frequency and staff roster in a safe order, and appends one audit_log row. It keeps the practice, its users, reports, runs and findings, so it is not enough alone. The script uses it for the PHI tables.
- The daily retention job and deletion requests are on hold in code (they only log), and the staging reset refuses production and only removes seeded practices. Neither can do this job.
- Cascade rules: about 30 tables cascade from the practice; about 50 do not (profiles, runs, reports, findings, files, payers, providers, BAA and others), so they must be removed before the practice row.
- Three guards matter: audit_log refuses every update and delete (the script never touches existing rows); contract calculations refuse deletion while a published report exists (reports go first); storage refuses SQL deletes (`storage.protect_delete`), so files are removed in the dashboard.

## 3. The transaction

It starts as a dry run: it does everything, then stops with an error that lists the before and after counts and rolls back. Change `true` to `false` on the marked line to delete for real.

```sql
BEGIN;
SET LOCAL lock_timeout = '10s';
CREATE TEMP TABLE _cfg AS SELECT true AS dry_run;   -- <<< set to false to really delete
CREATE TEMP TABLE _t_orgs AS SELECT id FROM public.organizations
  WHERE is_test AND NOT coalesce(is_internal, false);
CREATE TEMP TABLE _t_users AS SELECT id FROM public.profiles
  WHERE org_id IN (SELECT id FROM _t_orgs);
CREATE TEMP TABLE _n (tbl text PRIMARY KEY, before_rows bigint, after_rows bigint);

DO $$ BEGIN
  IF (SELECT value FROM public.engine_settings WHERE key = 'uploads.accept_real') = 'true'::jsonb
    THEN RAISE EXCEPTION 'STOP: real uploads are switched on'; END IF;
  IF EXISTS (SELECT 1 FROM public.organizations
             WHERE NOT coalesce(is_internal, false) AND NOT coalesce(is_test, false))
    THEN RAISE EXCEPTION 'STOP: a non-test practice exists'; END IF;
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id IN (SELECT id FROM _t_users)
             AND role IN ('admin', 'coder', 'sales'))
    THEN RAISE EXCEPTION 'STOP: a staff profile sits inside a test practice'; END IF;
  IF EXISTS (SELECT 1 FROM public.audit_runs WHERE org_id IN (SELECT id FROM _t_orgs)
             AND status IN ('queued', 'running', 'scoring'))
    THEN RAISE EXCEPTION 'STOP: an audit is still running'; END IF;
END $$;

CREATE FUNCTION pg_temp.snap() RETURNS void LANGUAGE plpgsql AS $$
DECLARE r record; n bigint;
BEGIN
  FOR r IN SELECT c.table_name AS t FROM information_schema.columns c
           JOIN information_schema.tables t USING (table_schema, table_name)
           WHERE c.table_schema = 'public' AND c.column_name = 'org_id'
             AND t.table_type = 'BASE TABLE' AND c.table_name <> 'audit_log'
  LOOP
    EXECUTE format('SELECT count(*) FROM public.%I WHERE org_id IN (SELECT id FROM _t_orgs)', r.t) INTO n;
    INSERT INTO _n VALUES (r.t, n, NULL)
      ON CONFLICT (tbl) DO UPDATE SET after_rows = EXCLUDED.before_rows;
  END LOOP;
  INSERT INTO _n
  SELECT 'organizations (test)', count(*), NULL FROM public.organizations WHERE id IN (SELECT id FROM _t_orgs)
  UNION ALL SELECT 'auth.users (test)', count(*), NULL FROM auth.users WHERE id IN (SELECT id FROM _t_users)
  UNION ALL SELECT 'KEPT organizations (internal)', count(*), NULL FROM public.organizations WHERE is_internal
  UNION ALL SELECT 'KEPT staff profiles', count(*), NULL FROM public.profiles WHERE id NOT IN (SELECT id FROM _t_users)
  UNION ALL SELECT 'KEPT audit_log (may only grow)', count(*), NULL FROM public.audit_log
  ON CONFLICT (tbl) DO UPDATE SET after_rows = EXCLUDED.before_rows;
END $$;
SELECT pg_temp.snap();

-- a) the app's own purge for the PHI tables (appends one audit_log row per practice)
DELETE FROM public.appeal_status_events WHERE org_id IN (SELECT id FROM _t_orgs);
SELECT public.purge_org_phi(id, 'pre_go_live_key_rotation') FROM _t_orgs;

-- b) rows the generic step cannot reach or must precede
DELETE FROM public.enterprise_pdf_links WHERE org_id IN (SELECT id FROM _t_orgs);
DELETE FROM public.reports WHERE org_id IN (SELECT id FROM _t_orgs);
DELETE FROM public.baa_acceptance_details WHERE agreement_id IN
  (SELECT id FROM public.baa_agreements WHERE org_id IN (SELECT id FROM _t_orgs));
DELETE FROM public.call_request_email_leases WHERE outbox_id IN
  (SELECT id FROM public.email_outbox WHERE org_id IN (SELECT id FROM _t_orgs));
DELETE FROM public.enterprise_webhook_deliveries
  WHERE event_id IN (SELECT id FROM public.enterprise_webhook_events WHERE org_id IN (SELECT id FROM _t_orgs))
     OR subscription_id IN (SELECT id FROM public.enterprise_webhooks WHERE org_id IN (SELECT id FROM _t_orgs));
DELETE FROM public.enterprise_memberships WHERE user_id IN (SELECT id FROM _t_users);
DELETE FROM public.call_requests WHERE user_id IN (SELECT id FROM _t_users);

-- c) every other table with org_id, repeated until references allow it
DO $$
DECLARE r record; v_left int; v_prev int := -1;
BEGIN
  LOOP
    v_left := 0;
    FOR r IN SELECT c.table_name AS t FROM information_schema.columns c
             JOIN information_schema.tables t USING (table_schema, table_name)
             WHERE c.table_schema = 'public' AND c.column_name = 'org_id' AND t.table_type = 'BASE TABLE'
               AND c.table_name NOT IN ('organizations', 'profiles', 'audit_log')
    LOOP
      BEGIN
        EXECUTE format('DELETE FROM public.%I WHERE org_id IN (SELECT id FROM _t_orgs)', r.t);
      EXCEPTION WHEN foreign_key_violation THEN v_left := v_left + 1;
      END;
    END LOOP;
    EXIT WHEN v_left = 0;
    IF v_left = v_prev THEN RAISE EXCEPTION 'STOP: % tables still blocked by references', v_left; END IF;
    v_prev := v_left;
  END LOOP;
END $$;

-- d) per-user sign-in state, then the accounts, then the practices
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['assistant_usage', 'mfa_pending_setups', 'mfa_recovery_codes',
    'mfa_reset_approvals', 'security_revoked_sessions', 'security_session_activity',
    'security_session_proofs', 'staff_mfa_state']
  LOOP EXECUTE format('DELETE FROM public.%I WHERE user_id IN (SELECT id FROM _t_users)', t); END LOOP;
END $$;
DELETE FROM auth.users WHERE id IN (SELECT id FROM _t_users);   -- cascades profile, identities, sessions, MFA
DELETE FROM public.profiles WHERE id IN (SELECT id FROM _t_users);
DELETE FROM public.organizations WHERE id IN (SELECT id FROM _t_orgs);

SELECT pg_temp.snap();
DO $$ BEGIN
  IF (SELECT count(*) FROM public.claims) + (SELECT count(*) FROM public.claim_lines)
   + (SELECT count(*) FROM public.remits) + (SELECT count(*) FROM public.denials)
   + (SELECT count(*) FROM public.files) + (SELECT count(*) FROM public.reports)
   + (SELECT count(*) FROM public.findings) + (SELECT count(*) FROM public.audit_runs) > 0
    THEN RAISE EXCEPTION 'STOP: practice data remains'; END IF;
  IF (SELECT dry_run FROM _cfg) THEN
    RAISE EXCEPTION 'DRY RUN, nothing deleted. table=before>after: %',
      (SELECT string_agg(tbl || '=' || before_rows || '>' || after_rows, ', ' ORDER BY tbl)
       FROM _n WHERE before_rows > 0 OR after_rows > 0);
  END IF;
END $$;
COMMIT;
SELECT tbl, before_rows, after_rows FROM _n WHERE before_rows > 0 OR after_rows > 0 ORDER BY tbl;
```

Kept untouched: internal organizations, your admin profile, reference data, settings, feature flags, plan settings, prompts. audit_log: no existing row is edited or removed; the 43 Cedar Grove rows stay. The app's purge function appends new rows to it (one per practice), which keeps the hash chain valid. Also kept: `security_events` (3 sign-in events for the removed owner, no PHI) and `ai_summary_calls` (usage counts only).

Note: the feature flag `report_overview_v1` still lists the Cedar Grove id in its allow list. It is harmless and left alone because you asked to keep feature flags.

## 4. Storage files (SQL cannot delete them)

After the real run succeeds:

1. Supabase dashboard, project RevControl, Storage, bucket `uploads`.
2. Tick the folder `acc89913-e7ce-4a86-9874-594014059057` (21 objects) and choose Delete.
3. Confirm `uploads` is empty, and that `connector-drop` is empty (it is today). Leave `reference` alone: it holds reference data.

## Steps after approval

1. Save the script as `docs/2026-12-14_REMOVE_TEST_PRACTICES_RUN.sql` and in your Files.
2. Rehearse it on a throwaway local database built from `bootstrap/` with synthetic rows, and fix anything it shows before you get the final file.
3. You take a backup, run the dry run, read the counts, then set `false` and run it; then do the storage steps.
4. Record it in `docs/PROJECT_RECORD.md`. No app code, migrations or secrets change.

## Risks

- The script is not yet tested; step 2 does that. A blocked step makes the whole transaction roll back, so a failure leaves the data as it was.
- If the SQL editor is refused on `auth.users`, the script rolls back; I would then split that one line out and you delete the user under Authentication, Users.
- Scheduled jobs are on. Run it while no audit is in progress; the script stops if one is.
- Deletion is permanent apart from your backup.
