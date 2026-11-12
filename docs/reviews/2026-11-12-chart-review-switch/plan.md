# Chart-review AI switch — blocked pending SQL approval

## Why SQL is needed
- The current Feature flags screen calls `admin_save_feature_flag_reviewed`, which is not installed. Its existing installed setter does enforce admin, step-up and audit logging, but has no reason parameter.
- `start_chart_review` requires a passing Claude preflight and rejects recent AI failures. Skipping Claude only in code cannot start manual review without falsifying an AI success. Do not manufacture preflight successes.

## SQL
`proposed.sql` is UNAPPLIED: installs the missing reviewed setter, delegating to the existing authorized setter, and lets global OFF skip only AI readiness checks in start_chart_review. It changes no tables, RLS, audit-engine calculations, completed reviews or flag values. Capture exact start-function definition/grants and the setter's absence immediately before applying; use a separately approved exact undo. Requires isolated synthetic SQL acceptance before approval.

## Code after approval
- Add chart_review_ai to existing product flag catalogue; absent row defaults ON (explicit exception approved by Fiza).
- Reuse installed reviewed flag editor with authenticator, reason and hash-chained logging. Per-practice rollout and allow-list use the existing evaluator after checking missing-row ON semantics server-side.
- Gate start preflight, queued worker preflight, direct review and every transport attempt/repair. OFF creates no Claude calls, including ping; propagate a fixed OFF code rather than retry it.
- OFF drains only pending claimed encounters via create_chart_findings(p_review = null), whose existing result is ai_failed / AI unavailable. Do not touch accepted/completed reviews; do not decrypt/read notes for the manual fallback.
- Check OFF before backoff so unavailable AI cannot block manual review. Keep existing one-visit queue and end-of-run finalization.
- An already dispatched provider request cannot be recalled by a flag change. Recheck before dispatch and before repair/retry; never claim cancellation of an in-flight request.

## Tests
Synthetic OFF start/worker/direct/retry/repair zero-provider-call checks; ON-default/ON behavior; flag lookup errors fail closed; pending-only/manual queue readback; completed review unchanged; existing backoff and role restrictions retained. Browser OFF/save/read-back at 390/1024/1440 light/dark uses synthetic interception only. No real audit/AI calls or publication.
