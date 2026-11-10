# Admin AI test and lint — 10 November 2026

## Safety and AI button

Read-only checks confirmed `uploads.accept_real=false` and `ai_connection_test=true` with100%rollout. The AI test was already enabled when checked: no flag mutation was performed. Button: **Admin → Prompt versions (`/admin/prompts`) → Test connection**, immediately below the heading. Clicking requires a fresh six-digit authenticator code and sends only the existing fixed ping. Eight admin safeguard tests passed, including non-admin/session/AAL2/OFF/code/log-failure refusals. No provider call, audit rerun, report republish, ledger write, database mutation, SQL, migration, theme change or publication occurred.

Other existing hosted rows were not all OFF: `free_report_trim=true/100%` and `summit_demo=true/0%`. These were preserved, not silently switched off. `status_page=false`. Missing flags have their existing defaults; this is not evidence that every missing flag evaluates OFF. Admin browser access redirected to login: genuine signed-in button/provider flow remains unverified.

## Exact ignore paths

Both `eslint.config.js` and `.prettierignore` explicitly exclude:

- `src/routeTree.gen.ts`
- `src/integrations/supabase/auth-attacher.ts`
- `src/integrations/supabase/auth-middleware.ts`
- `src/integrations/supabase/client.server.ts`
- `src/integrations/supabase/client.ts`
- `src/integrations/supabase/cron-auth.ts`
- `src/integrations/supabase/previewAuthStorage.ts`
- `src/integrations/supabase/types.ts`
- `.workspace/skills/**` — installed workspace assets, not project-authored app code

No rule disabled; existing rule configuration preserved. Regression test confirms owned API/audit sources remain linted. ESLint still reads `.prettierrc` exactly.

## Counts and batch gates

| Stage                                     | Formatting errors | Other errors | Warnings | Safe tests                   |
| ----------------------------------------- | ----------------: | -----------: | -------: | ---------------------------- |
| Fresh baseline                            |              8268 |          138 |       54 | 746passed /4skipped /0failed |
| Generated/vendor ignores                  |                 0 |          138 |       54 | Baseline retained            |
| Batch1:10security-pattern errors          |                 0 |          128 |       54 | 750passed /4skipped /0failed |
| Batch2:12BOM/path errors                  |                 0 |          116 |       54 | 750passed /4skipped /0failed |
| Batch3:13financial/auth/alert type errors |                 1 |          103 |       52 | 751passed /4skipped /0failed |
| Batch4:16chart/note type errors           |                 0 |           87 |       52 | 751passed /4skipped /0failed |
| Batch5:9admin/QA/privacy-test type errors |                 0 |           78 |       52 | 751passed /4skipped /0failed |
| Batch6:14parser/MFA/queue test errors     |                 0 |           64 |       52 | 751passed /4skipped /0failed |
| Batch7:18admin/chat/signup/tool errors    |                 0 |           46 |       52 | 751passed /4skipped /0failed |

All batches removed at most20reported errors. Total92risky errors removed. Existing tests did not fail or become skipped; five new tests explain the baseline increase. The batch3formatting error was a missing final newline in the new financial test and was corrected. Warning decrease is removal of two obsolete suppression comments in alerts, not disabling warnings.

Compiler errors exposed by stricter note/QA/admin types were corrected before finishing; latest observed preview buildOK09:42:51UTC. No runtime fallback or calculation changed to satisfy typing. Typed boundary assertions describe existing external shapes; they do not certify runtime validation. Original validated chart object remains the object mutated/persisted.

Final full safe suite: Vitest733passed/4skipped; Bun6passed; Python6passed; Node6passed: **751passed/4skipped/0failed**. Full suites were run after each batch and compiler corrections. Synthetic coder keyboard A/E/Rreason/N:9/9width/theme scenarios passed, with screenshot readback. Authentic persistence/permissions and provider calls were not tested.

ESLint formatting target achieved: **0formatting errors**. A separate broad Prettier check still warns on three protected theme files: `src/styles.css`, `src/workspace-theme.css`, `src/components/report-rcm/report.css`. They were not formatted or added to ignores because the theme is locked; therefore repository-wide Prettier zero is NOT claimed.

## Remaining46errors — work not completed

| Path                                                       | Errors | Blocker                                                                                                                                                                 |
| ---------------------------------------------------------- | -----: | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/components/quality/DataQuality.tsx`                   |      1 | Ordered masked-export query builder requires a precise return contract plus paged export/error-path fixture; no cast-away shortcut applied                              |
| `supabase-source/functions/chart-review/index.ts`          |     14 | Legacy validator differs from the active strict schema; equivalence needs its own synthetic Deno harness, not copying the active schema and changing rejection behavior |
| `supabase-source/functions/manage-users/index.ts`          |      1 | Legacy handler needs its own synthetic authorization harness                                                                                                            |
| `supabase-source/functions/run-audit/index.ts`             |     13 | Legacy payload also drives live SAM structure; no broad guessed DTO/engine behavior substitution                                                                        |
| `supabase-source/functions/run-audit/publish_lock_test.ts` |      6 | Proxy/thenable fake must retain concurrency and raw-error masking assertions; Deno acceptance not run                                                                   |
| `supabase-source/functions/tier2/index.ts`                 |      6 | Legacy crypto/join/filename behavior differs from active code; Deno equivalence not run                                                                                 |
| `tests/engine_golden.test.ts`                              |      5 | Authentic isolated staging/fixed-clock golden acceptance not available; existing5DBtests excluded, not counted as passed                                                |

These fixes remain approved for behavior preservation; they need acceptance fixtures/infrastructure, not a new blanket approval. No remaining error or warning was suppressed.52warnings =38component-export +10hook dependencies +4obsolete suppression warnings; hooks/theme timing unchanged. Docker/Podman absent; disposable DB/RLS/golden/clock and real staging remain NOTRUN. Deno executable exists; its legacy suites were not run in this slice.

## Short launch follow-up summary

| Item                            | Status                                   | Blocker                                                           | Approval                                             |
| ------------------------------- | ---------------------------------------- | ----------------------------------------------------------------- | ---------------------------------------------------- |
| Formatting                      | Owned JS/TS lint formatting clear        | 3locked CSS formatting warnings                                   | Theme-file formatting not authorized                 |
| Risky lint                      | 92fixed;46remain                         | Legacy/export/golden equivalence coverage                         | Behavior-preserving work approved                    |
| Shared AI health/outcomes       | Code+synthetic tests done                | Genuine provider/persisted readback                               | Connection flag approved; no other switch activation |
| Backoff/retry/timeout           | Partial                                  | Durable retries, real-call breaker, worker budget/concurrency     | SeparateSQLgo if schema needed                       |
| Admin success/p95/cost          | Chart samples available;cost unavailable | Prices/complete usage/signed-in readback                          | Pricing/schema approval                              |
| Injection/schema/PHI/provenance | Code+synthetic tests done                | Allowed-path acceptance; no de-identification certification       | No realPHIdisclosure approval                        |
| Playwright/dependencyCI         | Gates/artifacts retained                 | GitHub/staging/inbox/cleanup/credentials;CDN coverage             | Infrastructure; no new feature approval              |
| Accessibility                   | Semantic/limited browser checks done     | Contrast/tour focus/native actions/help/zoom/authenticated audit  | Theme/behavior changes need approval                 |
| Uploads over50MiB               | Design only                              | Measurements/limits/futureSQL                                     | Approval before build                                |
| Golden/RLS/financial/retention  | Blocked;unchanged                        | Docker/clock/backup/fullrollback/SQLgo/lossless ledger projection | SeparateSQLapproval;retention dry-run only           |
| Legal/staging checklist         | Drafts retained                          | Owner/legal/vendor approval and covered external hosting          | Owner/legal approval                                 |

## Files changed

- Configuration: `eslint.config.js`, `.prettierignore`.
- Batch1: `src/lib/api.ts`, `src/lib/phi-hint.ts`, `src/lib/upload-archive.ts`, `src/lib/file-security.ts`, `src/backend/fns/connectors/types.ts`, `src/backend/fns/email-delivery.server.ts`; new `tests/lint-security-equivalence.test.ts`; extended `tests/qa-lint-config.test.ts`.
- Batch2: `src/backend/fns/{parse-file,refresh-reference,tier2}.server.ts`, `supabase-source/functions/{parse-file,refresh-reference,tier2}/index.ts`; `tests/recovery-followup-parser.test.ts`, `tests/tier2-note-intake.test.ts`.
- Batch3: `src/backend/fns/run-audit.server.ts`, `src/backend/fns/audit-worker.server.ts`, `src/backend/fns/_shared/alerts.server.ts`, `src/backend/fns/manage-users.server.ts`, `tests/alert-grouping.test.ts`; new `tests/lint-financial-summary.test.ts`.
- Batch4: `src/backend/fns/chart-review.server.ts`, `src/backend/fns/tier2.server.ts`.
- Batch5: `src/backend/fns/admin-control.server.ts`, `src/pages/admin/QaReview.tsx`, `tests/baa-email-delivery.test.ts`, `tests/ai-regression-score.test.ts`.
- Batch6: `tests/parsers.test.ts`, `tests/mfa-staff-removal-guard.test.ts`, `tests/tier2-ai-preflight.test.ts`, `tests/tier2-review-queue.test.ts`.
- Batch7: `src/components/admin/ControlCenter.tsx`, `src/pages/admin/OrgDetail.tsx`, `src/routes/api/assistant.ts`, `src/routes/api/signup-check.ts`, `tools/ci_golden_engine.ts`, `tools/ai_regression.ts`, `tools/tier2_model_compare.ts`.
- Records: approved archived plan, `roadmap.md`, `docs/PROJECT_RECORD.md`, this report.

SQL/migrations/secrets requested: none. No engine SQL, audit math, RLS, golden inputs/expected totals, CSS/theme, dependency versions or reports changed. No publication.
