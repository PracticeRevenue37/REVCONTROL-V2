# Handoff: start-audit / run-audit (review before deploying)

This is a code handoff, not a deployment. Nothing has been applied to the production project.

## Files

| File                                                                                                    | Status                                                                  |
| ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `supabase-source/functions/start-audit/index.ts`                                                        | NEW – complete                                                          |
| `supabase-source/functions/start-audit/index_test.ts`                                                   | NEW – synthetic tests                                                   |
| `supabase-source/migrations/0016_start_audit_guard.sql`                                                 | NEW – additive only                                                     |
| `src/pages/portal/Onboarding.tsx`                                                                       | CHANGED – "Run my audit" calls `start-audit` only                       |
| `supabase-source/functions/run-audit/index.ts`                                                          | CHANGED – service-role only; safe error codes                           |
| `supabase-source/functions/audit-action/index.ts`                                                       | NEW – secure browser entry for restart/rerun/republish/tier2 publish    |
| `supabase-source/functions/audit-action/index_test.ts`                                                  | NEW – synthetic tests                                                   |
| `supabase-source/functions/_shared/safe-error.ts`, `_shared/test-env.ts`                                | NEW – safe codes, safe logging, test setup                              |
| `supabase-source/migrations/0018_tier2_publish_lock.sql`                                                | NEW – Tier 2 publish idempotency lock                                   |
| `supabase-source/functions/run-audit/publish_lock_test.ts`                                              | NEW – synthetic concurrency test                                        |
| `supabase-source/migrations/0017_safe_engine_errors.sql`                                                | NEW – `error_code` column, PHI-safe `run_engine`                        |
| `supabase-source/tests/run_engine_safe_error.sql`                                                       | NEW – staging SQL test (rolls back)                                     |
| `tests/no-client-run-audit.test.ts`                                                                     | NEW – fails if any frontend file calls run-audit or holds a service key |
| `src/pages/portal/{RunStatus,Audits,Report}.tsx`, `src/pages/admin/{OrgDetail,Exclusions,QaReview}.tsx` | CHANGED – call `audit-action` (no visual change)                        |

## How it works

1. "Run my audit" -> `start-audit` (user JWT). Org and role come from `profiles`, never the browser.
2. Checks: signed in, `practice_owner`, signed BAA, parsed 835, parsed 837P or charge detail, claims exist, no active run.
3. Calls existing `start_audit()` RPC: one `audit_runs` row + 12 `engine_jobs` rows (`denials, ar, ncci, underpayment, em_distribution, modifiers, icd10, hygiene, specialty, exclusion, enrollment, workflow`) + `audit_log` row, in one transaction. Also enforces 95% payer-type coverage.
4. Calls `run-audit` with the service role in the background. The status page already reads `audit_runs` + `engine_jobs`.
5. `run-audit` runs each engine through the `run_engine` SQL function (5-min timeout, 3 attempts, stores attempts/timestamps/error), then scores and publishes via `build_report_payload`.

## Engine status: NOT production-ready

All 12 checks (`denials, ar, ncci, underpayment, em_distribution, modifiers, icd10, hygiene, specialty, exclusion, enrollment, workflow`) are **UNTESTED**. They must **not** be marked production-ready, and no report from them may be shown to a practice as final, until each has been run on a synthetic staging org and its results checked by a certified coder. A job is `done` only when its SQL actually finishes; nothing writes made-up findings, scores, dollars or completed audits.
Not built/deployed: `tier2`, `chart-review`, `send-email`, `daily-jobs` (retries), `refresh-reference` (NCCI/MPFS data; without it `ncci` and `underpayment` return empty results).

## Known mismatches / risks for review

- `run_engine` stores raw `sqlerrm` in `engine_jobs.error`, and `run-audit` logs raw error text. A database error can include row values. Recommend replacing both with a fixed message plus SQLSTATE before production.
- RESOLVED: browser calls to `run-audit` removed (see "Browser calls replaced").
- RESOLVED: raw error text removed from `run-audit`, `run_engine` and logs (see "Safe error codes"). Rows written before 0017 may still hold raw text; optional cleanup SQL is in 0017's header.

## Browser calls replaced (security fix 2)

`run-audit` now accepts ONLY the service-role key (403 `FORBIDDEN` otherwise). The browser uses `audit-action`, which verifies the JWT, reads role/org from `profiles` / `org_assignments` / `is_admin()` server-side, and never trusts org_id, user_id or role from the request. Another org's user gets `NOT_FOUND`.

| Screen / file                                                                                | Old call                           | New call                                         | Who may do it                                                                                                                                              |
| -------------------------------------------------------------------------------------------- | ---------------------------------- | ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Status page restart – `src/pages/portal/RunStatus.tsx`                                       | `run-audit {run_id}`               | `audit-action {action:"restart"}`                | Owner of the run's org, or admin. Atomic claim (queued/failed -> running) + check for other active runs; `restart_audit` audit-log row                     |
| Audits list "Start again" – `src/pages/portal/Audits.tsx`                                    | same                               | same                                             | same                                                                                                                                                       |
| Admin engine re-run – `src/pages/admin/OrgDetail.tsx`                                        | `admin_rerun_engine` + `run-audit` | `audit-action {action:"rerun_engine", engine}`   | Admin only; engine name must be one of the 12; logged by `admin_rerun_engine`                                                                              |
| Admin republish – `src/pages/admin/OrgDetail.tsx`                                            | `run-audit {action:"publish"}`     | `audit-action {action:"republish", change_note}` | Admin only, note required (max 500 chars); inserts a NEW report version (old versions kept); `republish_report` + `publish_report` log rows                |
| Exclusion review publish – `src/pages/admin/Exclusions.tsx`                                  | same                               | `audit-action {action:"republish"}`              | Admin only; note = "Exclusion confirmed/cleared"                                                                                                           |
| Tier 2 auto-publish after QA – `src/pages/admin/QaReview.tsx`, `src/pages/portal/Report.tsx` | `run-audit {action:"publish"}`     | `audit-action {action:"tier2_publish"}`          | Admin, coder assigned to that org, or owner; only when run is tier 2 AND status `scoring` (first publish, not a republish); `tier2_publish_report` log row |

## Tier 2 authorization rules

`tier2_publish` is allowed only when the server verifies ALL of: valid signed-in user; run exists; caller is an admin, the coder assigned to that run's practice (`org_assignments`), or the practice owner of that run's org; run is Tier 2 with status `scoring`; every sampled encounter (except notes marked unavailable) is `qa_complete`. Otherwise: `NOT_SIGNED_IN`, `NOT_FOUND`, `FORBIDDEN` or `INVALID_STATE`. Admin `republish` (with note) is separate and admin-only.

## Duplicate-publish protection

Migration 0018 adds `report_publish_locks` (primary key `run_id`, service role only). `run-audit` `publish()` inserts the lock before building a Tier 2 first-publish report. A second simultaneous request hits the key and returns `{ ok: true, already_published: true, version }` - no second version. Applies to every caller (browser via `audit-action`, and `daily-jobs`). If publishing fails, only the lock row is removed so a retry can work; reports are never deleted. Admin republish with a note intentionally creates version N+1. Synthetic concurrency test: `functions/run-audit/publish_lock_test.ts`.

## Old-error cleanup procedure

1. Review the cleanup SQL in the header of `0017_safe_engine_errors.sql` (it is commented out; the migration does not run it).
2. On STAGING with a synthetic copy: run the verification query (counts only) -> run the cleanup in a transaction -> rerun verification; expect `unsafe_failed = 0`, `bad_codes = 0`.
3. Never `select error` to inspect old values; use the count query only.
4. Production cleanup only after staging sign-off and a backup; same three steps.

## Confirmed

- No browser code calls `run-audit` (enforced by `tests/no-client-run-audit.test.ts`).
- No frontend file contains a service-role key (same test).
- `daily-jobs` calls `run-audit` only with the service-role key from server env; `run-audit` rejects everything else.
- No raw error text is logged, stored or returned by `start-audit`, `audit-action`, `run-audit` or `run_engine` (after 0017 + cleanup).
- No fake findings, scores, dollars or completed audits are created anywhere.

## Safe error codes

Format: `^[A-Z][A-Z_]{2,40}$`. Response body: `{ "code": "<CODE>", "error": "<fixed message>" }`. Never contains raw database/provider text, SQL, row values, URLs or stack traces.
Codes: `ENGINE_FAILED, DATABASE_OPERATION_FAILED, REFERENCE_DATA_MISSING, TIMEOUT, DEPENDENCY_UNAVAILABLE, VALIDATION_FAILED, NOT_SIGNED_IN, FORBIDDEN, ADMIN_ONLY, NOT_FOUND, ALREADY_RUNNING, NOTE_REQUIRED, INVALID_STATE, INTERNAL_ERROR` (defined in `functions/_shared/safe-error.ts`).

- `engine_jobs.error` = fixed message; new `engine_jobs.error_code` = code (migration 0017). Mapping uses SQLSTATE only.
- Logs are one JSON line: `{code, step, run_id?, engine?, attempt?}`; `safeLog` drops any free-text value.
- Retries/attempts unchanged; a timed-out or failed engine is set `failed` and is never marked done.

## Migration 0016

Partial unique index (one active Tier 1 run per org), two lookup indexes, adds `audit_runs`/`engine_jobs` to realtime. No drops, no data changes, RLS untouched. Rollback steps are in the file header (manual).

## PRODUCTION DEPLOYMENT IS BLOCKED

Production deployment remains blocked until ALL of these are done:

1. Every item in the staging security checklist below passes and is signed off.
2. Old-error cleanup run and verified (0 / 0) on staging.
3. Migrations 0016, 0017, 0018 applied and verified on staging.
4. All 12 engines run on a synthetic org and checked by a certified coder.
5. Backup / point-in-time recovery confirmed for production.
6. Missing services (`refresh-reference`, `send-email`, `tier2`, `chart-review`, `daily-jobs`) built and tested, or their features hidden.

## Staging deployment (do this first)

1. Use a separate staging project with synthetic data only (no PHI).
2. Check for duplicate active runs (query in 0016 header); fail extras.
3. `supabase link --project-ref <STAGING_REF>` then `supabase db push`.
4. `supabase functions deploy start-audit audit-action run-audit`.
5. Confirm both answer `OPTIONS` with 200.
6. `deno test --allow-net --allow-env supabase-source/functions/start-audit` (integration: `SA_IT=1` + synthetic tokens, see test header).
7. Complete the manual checklist below and coder review of every engine's output.

## Production deployment (only after staging sign-off)

1. Written approval from the technical lead and compliance owner.
2. Take a database backup / confirm point-in-time recovery.
3. Run the duplicate-active-run query on production; resolve any rows.
4. `supabase link --project-ref <PRODUCTION_REF>`, `supabase db push`, `supabase functions deploy start-audit audit-action run-audit`.
5. Smoke test with one internal test practice only; then use "Start processing again" on stuck run `24183b1b-…`.

## Rollback (migration 0016, manual)

Not automatic. Run in SQL editor:

```sql
drop index if exists public.audit_runs_one_active_tier1;
drop index if exists public.engine_jobs_run_idx;
drop index if exists public.files_org_status_type_idx;
alter publication supabase_realtime drop table public.audit_runs, public.engine_jobs;
```

Then `supabase functions delete start-audit` and revert the "Run my audit" button to the previous version. No data is lost; dropping the unique index removes the database-level duplicate guard (the `start_audit()` check remains).

## Rollback (migration 0017, manual)

Not recommended (restores raw-error behaviour). Re-run the `run_engine` definition from 0008, then optionally `alter table public.engine_jobs drop column error_code;`. Redeploy the previous `run-audit` and remove `audit-action` only together with reverting the six screens.

## Staging security test checklist

- [ ] `bun test tests/no-client-run-audit.test.ts` passes
- [ ] `deno test --allow-env --allow-read --allow-net supabase-source/functions` passes (unit)
- [ ] Same with `AA_IT=1` / `SA_IT=1` and synthetic staging tokens (integration)
- [ ] `psql $STAGING_DB_URL -f supabase-source/tests/run_engine_safe_error.sql` prints PASS
- [ ] Calling `run-audit` with a user JWT returns 403 `FORBIDDEN`
- [ ] Practice member restart -> `FORBIDDEN`; other-org restart/republish -> `NOT_FOUND`; owner republish -> `ADMIN_ONLY`; admin republish without note -> `NOTE_REQUIRED`
- [ ] Two simultaneous restarts -> one OK, one `ALREADY_RUNNING`; only one active run
- [ ] Force an engine failure: `engine_jobs.error` is a fixed sentence, `error_code` matches the format, status stays `failed`, attempts counted
- [ ] Function logs (all three functions) show only JSON lines with codes/ids
- [ ] `audit_log` rows: `restart_audit`, `republish_report`, `rerun_engine:*`, `tier2_publish_report` contain only ids and action names
- [ ] Republish creates version N+1 and keeps version N
- [ ] Two simultaneous Tier 2 publishes -> exactly one new version; the other returns `already_published`
- [ ] Tier 2 publish by owner/assigned coder/admin works only in `scoring` with all encounters QA-complete; other-org user -> `NOT_FOUND`
- [ ] Old-error verification query returns 0 / 0 after cleanup

## Secrets (names only)

Required: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (auto-set by Supabase).
Optional for run-audit: `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, `SAM_API_KEY`, `PECOS_DATASET_ID`.

## Manual test checklist (synthetic org only)

- [ ] Signed out -> 401 "Please sign in again."
- [ ] Practice member -> "Only the practice owner can start an audit."
- [ ] Owner, no BAA -> BAA message
- [ ] Owner, no parsed 835 -> 835 message; no 837P/charge detail -> claims-file message
- [ ] Valid org -> one run, 12 queued jobs, redirect to status page
- [ ] Double-click / second request -> no second run, goes to existing status page
- [ ] Other org's user cannot read the run or its jobs
- [ ] Function logs contain only ids and codes, no names/DOB/accounts
- [ ] Jobs move queued -> running -> done/failed; failed jobs show attempts and a short error
