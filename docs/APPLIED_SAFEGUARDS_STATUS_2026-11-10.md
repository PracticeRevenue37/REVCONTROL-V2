# 10 November 2026 — applied safeguards and open acceptance

Fiza confirmed backup completion and independently authorized continuing unrelated items after failures. No publication, switch changes, audit engine changes, report republishing or retention-setting write.

## Applied on current database

| Change | Migration | Byte-identical mirror | Rollback |
|---|---|---|---|
| Greatest release/upload retention clock, exclusions and bounded scrub selection | drizzle/migrations/0133_retention_greatest_clock.sql | supabase-source/migrations/0134_retention_greatest_clock.sql | docs/rollback/2026-11-10_retention_greatest_rollback.sql |
| Explicit correction withdrawal/reason, restrictive report visibility and correcting DTO | drizzle/migrations/0134_report_correction_withdrawal_access.sql | supabase-source/migrations/0135_report_correction_withdrawal_access.sql | docs/rollback/2026-11-10_report_corrections_rollback.sql |
| Service-only Summit ledger/event archive | drizzle/migrations/0135_summit_ledger_reversible_archive.sql | supabase-source/migrations/0136_summit_ledger_reversible_archive.sql | Retain archive; source rows/events are unchanged, so no data restoration required |

All migrations ran atomically through the migration tool. Exact pre-change definitions/permissions and report hashes are captured under docs/rollback/*1041*, *1042* and *1046*. Report rollback restores old read behavior and preserves additive withdrawal history; it is not a reversal of correction history. No rollback was invoked because no immediate applied-definition/count/hash check failed.

## Immediate checks

- Table-only retention comparison at 10:46:07 UTC: old 0 / proposed explicit90 0. Post-application selection at 10:47:40 UTC: 0. Both routines read back with service-only EXECUTE permissions; no grants were widened.
- Five withdrawn reports: 33266f9e v2; 42ad86d9 v1; 4ad15d8a v1; a23b2346 v2; bc08a712 v1. Each reason is Exclusion confirmation reversed; existing change_note retained. All 18 report payload hashes match pre-change values.
- can_see_phi delegates to is_member; same-practice practice_member is explicitly included. No membership or role function changed. This is definition inspection, not simulated-session acceptance.
- Archive contains exactly 817 ledger snapshots and 3 event snapshots; RLS enabled and no browser privileges. First archive attempt failed atomically because event IDs are bigint, not UUID; corrected archive uses typed text source IDs. No partial archive remained from that failed attempt.
- Summit source ledger remains 817 rows / Identified $46,534.75. No rows/events deleted or rebuilt. Report headline $22,357.90 includes $7,988.31 prevention dollars; recovery-relevant headline buckets total $14,369.59, with annualized underpayment differing from ledger period amounts. Aged A/R aggregate has no claim-line identity. A safe canonical rebuild must resolve these mappings and must not force the entire headline into recoverable ledger lines.

## AI comparison

204-case supplied set validated; 52 overcoded E/M,45 undercoded E/M,69 unsupported modifier25 positives,45 clean controls. Runner now accepts exact hash-matched v1/v4 snapshots, direct synthetic-only notes with fictional identifying headers removed, shared one-repair validation and aggregate-only results.

Both models were attempted on the first clean case. v1 exhausted the one repair: SCHEMA_INVALID,3864 input/1668 output tokens,34971.873ms. v4 returned HTTP_400 before output:0 recorded tokens,243.633ms. No provider response bodies retained, no paid retry. Exhausted-validator classification was corrected offline and regression-tested. Per-type completed-set precision/recall,p95 and verified-price cost are unavailable; one-case latencies are not 204-case p95. Saved partial aggregate results: docs/TIER2_REGRESSION_PARTIAL_2026-11-10.json.

v4 exists only as an offline comparison candidate snapshot, not a database prompt row. Saved candidate creation still requires genuine admin/fresh step-up; no bypass was introduced. No promotion/certification or report publishing.

## Settings and frontend

Removed the disabled Audit engine Data retention card and excluded its key from generic Thresholds editing. Single control: Admin settings (/admin/settings) → Data retention, not Audit engine. Its save uses admin_set_setting with retention.days_after_release. Canonical key remains absent; the current control reports unavailable while absent, so do not claim the user can initialize90 through it yet.

Report page handles the correcting DTO explicitly with This report is being corrected. Synthetic browser harness failed to reach rendered headings; signed-in visual acceptance remains unverified. No theme/CSS changes.

## Aliza's additional QA SQL

Alerts/promotion/retirement/LEIE prepared set remains UNAPPLIED. Latest supplied backup timestamp is a placeholder, although Fiza separately confirmed completion. Required immediate privileged admin_alerts_for_job/ai_model_retirements calls and rollback-only prompt activation test cannot be exercised through the restricted read tool. Existing test script explicitly requires disposable infrastructure and replaces guards; it must not run on current database. No permissions/guards were bypassed. Fresh four-function rollback captured at docs/rollback/2026-11-10_qa_current_exact_rollback.sql; retirement setting restore must capture actual row immediately before any future application.

Latest observed hourly worker was10:17:06UTC,200,alerts ok; this precedes applied changes. Next hourly outcome is NOT observed, and nothing runs after this turn.

## Tests

Safe local suite before final error-code correction:754Vitest passed/4skipped;6Bun passed/0failed. Final focused classification/fixture/report checks:30passed. Changed-file lint passed; preview build OK. Full final counts recorded in closing reply. Five database golden tests excluded; disposable SQL/isolation and genuine owner/member/admin/other-practice session matrix NOT RUN. No assertion of production acceptance.

## Files

App: src/pages/admin/EngineSettings.tsx,src/pages/portal/Report.tsx,src/lib/product-operations.ts,src/lib/ai-output.ts. Tools: tools/tier2_model_compare.ts,tools/tier2-regression-set.ts,tools/AGENTS.md. Tests: tests/tier2-regression-set.test.ts,tests/qa-report-safeguards.test.ts,tests/ai-output.test.ts,tests/sql/role_isolation_matrix.sql. SQL/status/rollback files listed above; generated database types regenerated by migration tool. Project record and roadmap updated.

Open: full real-session report matrix/visual acceptance; direct-model failure diagnosis and verified cost; authenticated saved inactivev4; mapped canonical ledger rebuild/idempotency; QA SQL atomic postchecks/rollback exercise and next-hour monitoring. No secret requested or disclosed.