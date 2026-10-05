# Handoff: start-audit / run-audit (review before deploying)

This is a code handoff, not a deployment. Nothing has been applied to the production project.

## Files
| File | Status |
|---|---|
| `supabase-source/functions/start-audit/index.ts` | NEW – complete |
| `supabase-source/functions/start-audit/index_test.ts` | NEW – synthetic tests |
| `supabase-source/migrations/0016_start_audit_guard.sql` | NEW – additive only |
| `src/pages/portal/Onboarding.tsx` | CHANGED – "Run my audit" calls `start-audit` only |
| `supabase-source/functions/run-audit/index.ts` | UNCHANGED – existing worker, written earlier, never deployed |

## How it works
1. "Run my audit" -> `start-audit` (user JWT). Org and role come from `profiles`, never the browser.
2. Checks: signed in, `practice_owner`, signed BAA, parsed 835, parsed 837P or charge detail, claims exist, no active run.
3. Calls existing `start_audit()` RPC: one `audit_runs` row + 12 `engine_jobs` rows (`denials, ar, ncci, underpayment, em_distribution, modifiers, icd10, hygiene, specialty, exclusion, enrollment, workflow`) + `audit_log` row, in one transaction. Also enforces 95% payer-type coverage.
4. Calls `run-audit` with the service role in the background. The status page already reads `audit_runs` + `engine_jobs`.
5. `run-audit` runs each engine through the `run_engine` SQL function (5-min timeout, 3 attempts, stores attempts/timestamps/error), then scores and publishes via `build_report_payload`.

## Engine status (honest)
The 12 engine SQL functions exist in migrations 0008/0011, but none has been run against real data or tested by your team. Treat all as **untested** until a synthetic org produces checked results. Engines never write made-up findings: a job only becomes `done` when its SQL finishes. Still not built/deployed: `tier2`, `chart-review`, `send-email`, `daily-jobs` (retries), `refresh-reference` (NCCI/MPFS data — engines like `ncci`, `underpayment` give empty results without it).

## Migration 0016
Partial unique index (one active Tier 1 run per org), two lookup indexes, adds `audit_runs`/`engine_jobs` to realtime. No drops, no data changes, RLS untouched. Rollback steps are in the file header (manual).

## Deployment steps
1. Run on staging first. Check for duplicate active runs (query in 0016 header).
2. `supabase db push` (applies 0016 only if 0001–0015 are already applied).
3. `supabase functions deploy start-audit run-audit`
4. Confirm both answer `OPTIONS` with 200.
5. Run tests: `deno test --allow-net --allow-env supabase-source/functions/start-audit` (integration: set `SA_IT=1` + synthetic test tokens, see test header).
6. Press "Start processing again" on stuck run `24183b1b-…` or start a new audit for a synthetic org.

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
