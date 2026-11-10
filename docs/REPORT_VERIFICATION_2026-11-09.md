# Report verification — 9 November 2026

## Outcome

Text-only corrections completed; appeal status-entry three-column layout restored. No new migrations, database writes, switches, audits, summary calls or publication.

## Tests

| Test file/suite                                           | Result                   | Reason/evidence                                                                                   |
| --------------------------------------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------- |
| Full Vitest suite, 96 files                               | 580 PASS, 4 SKIP, 0 FAIL | Existing CI exclusions preserved                                                                  |
| tests/parsers.test.ts + tests/no-client-run-audit.test.ts | 6 PASS, 0 FAIL           | Bun                                                                                               |
| tests/engine_golden.test.ts                               | 5 SKIP                   | Guarded staging target not configured                                                             |
| tools/ci_golden_engine.ts                                 | NOT RUN                  | Disposable-only; independent Auth/Storage/API writes cannot be SQL-rolled-back                    |
| tests/sql/role_isolation_matrix.sql                       | NOT RUN                  | Disposable-only; broad identities/shared settings/table/RPC probes                                |
| supabase-source/tests/rls_test.sql                        | NOT RUN                  | Separate staging/local fixtures, not existing Summit tests                                        |
| Synthetic web rendering                                   | CHECKED                  | 49/74/85+ markers non-overlapping at 390/1024/1440; light/dark/system captured                    |
| Synthetic actual PDF                                      | CHECKED                  | Scorecard and owner-note pages inspected; all three target values separated, explanation rendered |
| Preview compilation                                       | OK                       | Latest observability build entry                                                                  |

Total unit suite: **586 passed, 9 skipped, 0 failed**. Synthetic browser checks do not verify signed-in Summit, permissions, actual remit linking or full accessibility conformance.

## Audit and AI blockers

Managed reads show latest Summit audit `0f97dcc0-5cfe-46bc-bf2c-06de8bb5227a`, dated November 6, complete, published, headline $22,357.90. No November 9 run is visible; its full golden table and publication/hold result must not be fabricated or substituted with an older run. Need its page link/run ID and verified access.

Historical baseline located: `a23b2346-c723-49d8-9dce-9e23a576b8a2`, version 7, published November 4 **12:16:06 UTC**, headline $22,403.40. Supplied “16:14” timestamp differs. The older November 6 report is $45.50 lower; its recoverable-denial bucket is $2,071.47 versus $2,116.97, while the other five headline buckets match. This is an old-to-old stored comparison, not a fresh golden pass.

Published health at 11:18:03 UTC: HTTP 200, database/storage/AI/email/queue/CRM OK; email delivery 100%, waiting/running queue zero. This checks configuration and recent error counters, not a successful Anthropic request. Replacement key is saved; no new-run Claude summary generated. Existing buildNarrative is an internal queue step, and publish invokes outbound services; do not bypass service/session guards or republish merely to test the key.

## Appearance and estimate scope

Whole feature comparison baseline: `a858dc7` to current HEAD/worktree. Zero changes to tailwind.config.js, global/theme CSS and shared UI components. Added estimate text uses existing elements/classes; only changed existing layout class is restoration of the appeal status-entry grid to sm:grid-cols-3. Removed manual amount input stays removed per evidence-based recovery requirements. Payment-proven recovered amounts remain labelled recovered, not estimate.

Quick Wins dollar labels say Estimate; Free description says estimated/screening and contains no amounts. Global rate warning is in the existing Win rates card subtitle and confirmation paragraph. Per-org rate application requires locked engine changes. No approvals or switches changed.

## Files changed in this follow-up

- src/components/appeals/AppealsWorkbench.tsx
- src/components/report/Denials.tsx
- src/components/report/FindingsList.tsx
- src/components/report/Recovery.tsx
- src/components/report/Scorecard.tsx
- src/components/report/Summary.tsx
- src/components/report/TeamGaps.tsx
- src/lib/report-to-rcm.ts
- src/pages/admin/EngineSettings.tsx
- docs/PROJECT_RECORD.md
- docs/REPORT_VERIFICATION_2026-11-09.md
- roadmap.md
- .lovable/plan/summit-verification-and-frozen-appearance-report-fixes-2026-11-09.md (approved plan)

## Earlier feature files in the whole diff

- .lovable/plan/report-text-fixes-and-pre-activation-verification-2026-11-09.md
- drizzle/migrations/0132_quick_wins_remit_link_overturn.sql
- drizzle/migrations/meta/0132_snapshot.json
- drizzle/migrations/meta/_journal.json
- supabase-source/migrations/0133_quick_wins_remit_link_overturn.sql (same migration mirror, not a second migration)
- src/backend/fns/appeals.server.ts
- src/backend/fns/daily-jobs.server.ts
- src/backend/fns/run-audit.server.ts
- src/integrations/supabase/types.ts
- src/lib/product-operations.ts
- src/lib/quick-wins.ts
- src/types.ts
- tests/quick-wins.test.ts
- tests/sql/role_isolation_matrix.sql

**Migrations in this follow-up: none.** Earlier migration 0132/source 0133 was already applied; no SQL to run again. No engine definitions, audit math, existing RLS or authoritative golden values changed in this follow-up.
