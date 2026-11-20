# Tasks 10–12: proposals only — not executed

20 November 2026. Live was read as synthetic-only by the user's statement; uploads.accept_real was independently read OFF. This is an explicit proposal for live, not authority to run it. No practices, users, files, audits, reports, mail or AI calls were created during this review.

## Shared safety gate and cleanup

Require Fiza's separate go, a reviewed fresh backup, a verified manifest and authenticated admin with fresh TOTP. Retain all existing IDs and counters before setup; use new randomly generated IDs and names prefixed `LOAD-20261120-` or `E2E-20261120-`. Every new account uses a unique plus-address of revlensucontrolbilling@gmail.com. Never copy Summit inputs, accept Summit's BAA, enable real uploads, or alter a worker/prompt/engine/flag for convenience.

`docs/test-copy/PLAN.md` requires a disposable isolated backend and forbids live fallback; live execution therefore requires an explicit task-specific override of that earlier test-target guard, not a hidden bypass. Review the current grant matrix and outbound callers first. App mail and Auth mail need independently verified exact plus-address allowlists. Existing hourly jobs must not be redirected or run manually against unrelated pending mail. Tier 2 AI costs require a spending cap supplied by Fiza before execution.

Persistent hash-chained audit records are a required exception to “delete everything”: keep setup, access, download and cleanup evidence. Do not delete those logs or break their chain. No arbitrary table-wide reset, TRUNCATE, disabling triggers, RLS bypass, or deletion based on name alone.

## Task 10 — twenty concurrent Tier 1 runs

1. Build 20 independent generator fixtures offline from tools/generate_synthetic_data.py, each with distinct synthetic practice/provider/claim identities and valid NPI check digits; validate expected outcomes before setup. Never reuse the cross-org duplicate fingerprints.
2. Create twenty synthetic owners through the normal Auth API at `revlensucontrolbilling+load-20261120-01@gmail.com` through `+load-20261120-20@gmail.com`; confirm by the actual email links. Provision TEST organization state with the reviewed setup below after capture of exact generated IDs. Complete the current BAA flow with synthetic signers and linked agreement/details before any file insertion; no BAA exemptions.
3. Upload through the ordinary upload batch/register/parser paths, map required data, and verify readiness. Record object paths/content hashes in the manifest.
4. Submit twenty `start_audit` requests concurrently through the twenty normal sessions, recording server acceptance times/run IDs. Keep the five-job worker unchanged. Do not use publish, republish, auto-publish helpers or report-release actions. First verify automatic finalization cannot publish/email these runs; this is a prerequisite, not an assumption. If there is no supported hold-only execution path, STOP rather than altering the engines.
5. Poll each manifest run: accepted, queued, started, scoring, ready-to-publish (including QA/hold reasons), failed; record elapsed seconds, every persisted job attempt/retry/error code. Pass requires all twenty reach ready-to-publish without publication, and exact baseline rows/hashes outside the manifest remain unchanged.
6. Cancel/stop only manifest work, wait for no running attempts, delete manifest-owned storage through the normal storage API, then review dependency-ordered exact-ID cleanup. Delete Auth users last through the Auth admin API; verify no orphaned private objects/jobs/users. Keep hash-chain evidence.

### Setup SQL (review skeleton; blocked until authenticated owner IDs and complete fixtures exist)

```sql
BEGIN;
SELECT public.require_admin();
SELECT public.security_require_step_up();
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.engine_settings
    WHERE key='uploads.accept_real' AND value IS DISTINCT FROM 'false'::jsonb)
  THEN RAISE EXCEPTION 'UPLOADS_MUST_STAY_OFF'; END IF;
END $$;
CREATE TEMP TABLE load_manifest (
  org_id uuid PRIMARY KEY, owner_id uuid UNIQUE NOT NULL,
  name text UNIQUE NOT NULL CHECK(name LIKE 'LOAD-20261120-%')
);
-- Populate exactly 20 literal generated IDs from the independently reviewed manifest.
-- No placeholder rows may be executed. Do not overwrite an existing organization.
DO $$ BEGIN
  IF (SELECT count(*) FROM load_manifest)<>20 THEN
    RAISE EXCEPTION 'COMPLETE_TWENTY_PRACTICE_MANIFEST_REQUIRED'; END IF;
  IF EXISTS (SELECT 1 FROM load_manifest m JOIN public.organizations o ON o.id=m.org_id)
  THEN RAISE EXCEPTION 'MANIFEST_ID_COLLISION'; END IF;
END $$;
-- Exact organization/profile inserts need current column/trigger and owner-creation review.
-- Auth, BAA signing, upload, mapping and start_audit run through their normal verified APIs.
ROLLBACK;
```

### Cleanup SQL (preflight only, deliberately no unreviewed cascading delete)

```sql
BEGIN;
SELECT public.require_admin();
SELECT public.security_require_step_up();
-- Recreate load_manifest with the exact approved setup IDs (not names/search matches).
DO $$ BEGIN
  IF (SELECT count(*) FROM load_manifest)<>20 OR EXISTS (
    SELECT 1 FROM load_manifest m LEFT JOIN public.organizations o ON o.id=m.org_id
    WHERE o.id IS NULL OR NOT o.is_test OR o.name<>m.name)
  THEN RAISE EXCEPTION 'CLEANUP_SCOPE_MISMATCH'; END IF;
  IF EXISTS (SELECT 1 FROM public.reports r JOIN load_manifest m ON m.org_id=r.org_id
    WHERE r.published_at IS NOT NULL)
  THEN RAISE EXCEPTION 'UNEXPECTED_PUBLISHED_REPORT'; END IF;
  IF EXISTS (SELECT 1 FROM public.audit_job_runs j JOIN load_manifest m ON m.org_id=j.org_id
    WHERE j.status='running') THEN RAISE EXCEPTION 'RUNNING_JOB'; END IF;
END $$;
-- Before adding DELETEs, enumerate every FK and bucket dependency for these exact IDs.
-- Refuse any outside-manifest dependent row. Preserve public.audit_log and its chain.
-- Never substitute DELETE organizations WHERE name LIKE ... or a broad cascade.
ROLLBACK;
```

This is not executable setup/cleanup yet: no synthetic manifest or exact dependency closure exists. No live load result is claimed.

## Task 11 — three end-to-end journeys

Use separate `+e2e-a-20261120`, `+e2e-b-20261120`, `+e2e-c-20261120` plus-addresses. For every step retain start/end UTC, seconds, result (PASS/FAIL/BLOCKED), fixed error and manifest-owned IDs only. Never include raw patient/notes in evidence.

| Journey | Normal steps | Pass condition |
|---|---|---|
| A | Free signup → receive verification link → activate → current BAA/signature/PDF hash → upload three synthetic files → required mapping → queued Tier 1 → authorized report → Download PDF → book call | Real persisted results read back through UI; web/PDF four-card parity; exact plus-address call email arrives. Report publication is not authorized, so obtaining a new practice-visible report is blocked until a specific synthetic report-release exception is granted. |
| B | Existing Tier 1 → Tier 2 sample → synthetic notes → existing de-identification/AI → coder QA → report | Exact sample identities and note validation; accepted AI outcomes; QA gate; version-bound figures. Automatic publication must be held; current behavior may require a separate explicitly approved synthetic-only exception. |
| C | Coder login/TOTP → assigned synthetic practice → split view → Accept → Edit with reason → Reject with reason → next encounter | Each decision persists to exactly its assigned synthetic encounter and audit record; keyboard paths work; other practice refused. |

Reuse task 10 manifest provenance/cleanup gates at smaller scope; plan each dependent table/object before execution. Do not call Tier 2 finalization from a route visit if it would publish. Authentication/confirmation, hosted email settings, real inbox readback, AI budget and exact cleanup are unverified; offline mocked passes are not journey acceptance.

## Task 12 — roles and every table/function

Seven accounts: owner A/member A, owner B/member B, coder, sales and admin; each at an exact `revlensucontrolbilling+roles-20261120-<role>@gmail.com` address. Two new TEST practices, generated synthetic records and explicit staff assignments. Normal password API sign-in, confirmation and actual TOTP; no mocked session or service-role requests count as role acceptance.

Build the manifest from information_schema tables, pg_proc signatures/ACLs, policies and bucket policies. Extend the existing tests/sql/role_isolation_matrix.sql probes without saving a migration. For every user/table: SELECT own/other rows, INSERT owned/foreign, UPDATE owned/foreign, DELETE own/foreign through the normal API. Restrict writes to disposable fixture IDs; a broad table operation is never an acceptable test. Every exposed RPC needs explicit valid synthetic arguments and classification: read, write, queue, disclosure, email, external/API, privileged maintenance. Admin's permitted mutations must also target only fixture IDs. Never invoke a destructive global/admin/reference operation with a real ID or let a permitted RPC send to an unapproved destination.

Negative control: deliberately ask owner A for a known owner-B sentinel, then have owner B verify it exists; the assertion must fail if owner A receives it. Include a deliberately allowed own-row control so empty tables cannot masquerade as isolation. Record expected/actual SQLSTATE/HTTP codes without bodies, tokens or identifiers in exported results.

Cleanup follows task 10 closure checks, no migration file, retaining security/audit evidence. Blocked until exhaustive per-RPC fixtures, safe outbound interception at the actual server boundary, verified live-test exception and reviewed exact-ID cleanup exist. Fiza's go alone cannot make unknown RPC effects safe.