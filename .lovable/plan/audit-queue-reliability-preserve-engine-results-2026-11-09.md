# Audit queue reliability — preserve engine results

## Existing foundation

- `audit_jobs` already exists as a pgmq queue; `audit_job_runs` already has the requested statuses, attempts and timing fields, with practice-member/admin read policies. Reuse them, not a second queue or replacement table.
- Readiness checks, immediate wake, minute backstop, two ordinary retries, scoring → narrative → publish, admin rerun and per-engine progress already exist. Timeout failures currently receive only one retry; worker claims currently execute in parallel.
- Read-only settings check confirms `uploads.accept_real` is OFF. No setting was changed.

## Build the smallest complete change

1. **Database orchestration only:** prepare one additive numbered migration extending existing queue functions and `audit_job_runs` with durable attempt ownership/lease fencing where needed. Keep every engine SQL function, scoring calculation, golden fixture and existing RLS policy byte-identical. Queue messages contain job references only, never patient data.
2. **Start audit:** keep owner, BAA, required-data, data-quality and plan/free-audit checks. Atomically create the run and engine manifest with durable enqueue; retain preparation dependencies. Request an immediate wake without waiting for engine work; scheduler recovers failed handoffs. Held runs must not execute.
3. **Bounded worker:** take at most five jobs, but execute one at a time under a database-backed single-flight lease to respect the standing house rule. Claim jobs just before execution so waiting jobs do not consume their five-minute runtime. Allow three total attempts, including timeout failures; retain 30-second/60-second backoff. Keep minute recovery only while work exists and reuse the existing schedule—no duplicate cron job.
4. **Hard timeout and crash recovery:** enforce the five-minute limit at the database execution boundary, not just with a browser/request timer. Recover interrupted attempts after lease expiry. Fence completion and side effects by attempt ownership; an old worker cannot overwrite a newer retry. Verify timeout configuration against the actual runtime before claiming a hard limit.
5. **Exactly-once transitions:** serialize finalization, use existing unique run/engine keys and atomic completion/enqueue. Score only when all required engines succeed or are legitimately skipped. An exhausted failure holds the report for admin correction; never label failure skipped or publish incomplete totals. Persist narrative results and publication identity; deduplicate downstream effects. Unknown AI outcomes pause for investigation rather than blindly repeating a billed request.
6. **Existing screens only:** update `src/pages/portal/RunStatus.tsx`, existing admin queue/practice-detail views and their authorized services. Keep “We're finishing your report” for clients, engine-level errors for admins, and existing “Re-run this engine” with fresh authorization and hash-chain logging. Show actual engine timing and measured remaining-time estimates; show unavailable when history is insufficient. No theme, global CSS, shared component, color, font or spacing changes.
7. **Default-OFF rollout:** add an `audit_queue_reliability` Product switch using existing controls. OFF preserves the existing queue behavior, including active runs. Pin each run's orchestration version so toggling cannot mix retry rules mid-run. Retain all Plans & limits enforcement. No switch activation or publishing in this task.

## Tables, functions and files in scope

- Existing tables: `audit_job_runs`, `audit_runs`, `engine_jobs`; existing product-switch configuration and hash-chained audit log. No replacement tables or changes to existing RLS.
- Queue helpers: enqueue, claim, finish, timeout/cancellation, wake, finalize and authorized admin retry. Wrappers may change; engine SQL and `score_audit` do not.
- Backend: `start-audit.server.ts`, `audit-worker.server.ts`, orchestration-only portions of `run-audit.server.ts` and `audit-action.server.ts`, existing authenticated job entry point if necessary.
- UI: existing Run Status, admin queue and Org Detail; existing product-switch definition, types as needed.
- Tests: queue/start/idempotency unit tests; `tests/sql/role_isolation_matrix.sql`, existing disposable RLS/golden tests, `tools/load_test.ts` and guarded staging fault-injection tests.
- Record exact final file/function/grant inventory and byte-identical migration mirror in `docs/PROJECT_RECORD.md` and `AGENTS.md`.

## Approval and safety gates

1. Wait for your **go** on this plan before implementation.
2. Before any database change, request a backup, wait for **backup done**, show the complete proposed SQL and touched objects, then wait for a separate **go**. Do not apply or schedule anything beforehand.
3. Database/load/fault tests use an isolated staging/disposable backend only. Current test database/app target configuration is absent. Never fall back to Main's shared backend or Summit production-linked TEST.
4. Staging acceptance also needs permission to enable the new switch **only on isolated staging**; until then, all switches remain OFF and that acceptance is blocked.

## Acceptance evidence

- Full test suite with passed/failed/skipped/blocked counts.
- SQL isolation/RLS: own-practice reads, other-practice denial, admin access, unauthorized queue writes/rerun denial; existing policies unchanged.
- Queue tests: five-job cap; single-flight execution; three attempts; 30/60-second backoff; five-minute cancellation; killed-worker retry; stale-completion rejection; duplicate enqueue/finalization/narrative/publication protection; permanent-failure hold and audited admin rerun; OFF behavior and plan limits.
- `tools/load_test.ts --staging`: 20 distinct synthetic TEST practices start concurrently and all reach the expected terminal state. Include a killed attempt and verify successful retry. Report completion times; do not guarantee arbitrary-size audits can finish without measurement.
- Golden engine checks: every expected figure against `docs/golden_expected.json`, including 130 Blue Cross lines / $861.02; identical results before/after orchestration hardening.
- Verify existing screens at 390/1024/1440 in all themes and audit the whole diff for protected styling/engine/RLS changes.

## Current blockers

- Isolated staging target and synthetic authorized test accounts are not available here; staging load, fault, golden and RLS tests cannot yet run.
- Nothing is implemented, migrated, enabled or published by preparing this plan. Only planning/roadmap records changed.
