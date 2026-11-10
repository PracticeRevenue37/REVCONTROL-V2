# Coder QA quality

## Implemented

- Existing QA review now verifies exact UTF-16 character spans on the server against the displayed note, rechecks them in the browser, and highlights only the selected finding. Mismatches and missing spans produce no highlight. Model confidence is labeled separately from measured quality.
- A accept, E edit, R reject, N complete/next; J/K finding navigation retained. Keyboard-accessible dialogs, required reasons, pending-save protection and readable phone actions. Existing second-review and SQL scoring retained; publication errors no longer silently swallowed.
- Active review sessions heartbeat every 15 seconds, exclude hidden tabs, cap server timing to elapsed time, and record coder/encounter. Metrics report last 30 days. Timing is an estimate, not billable time; abrupt browser closure can lose the last interval.
- Queue sorted by readiness plus 3 business days (UTC, weekends excluded, holidays not supplied); AI retries do not restart the deadline. TEST badges, second-review and overdue labels included.
- Every new decision snapshots AI review, prompt and finding type; earlier attributable decisions backfilled without changing decisions or dollars. Immutable history; aggregated first-review agreement and controlled rejection categories per prompt/type. Free-text reasons remain restricted.
- Chart prompt activation is database-gated, including direct writes and create-and-activate. Latest trusted complete evaluation must match prompt/model fingerprint, fixed fixture SHA-256 and scorer version, with nonzero counts, no failed cases, E/M ≥90%, procedures ≥95%. Existing active prompt remains active. Narrative behavior unchanged.
- Procedure regression scoring now penalizes extra predictions; empty/failed evaluations cannot pass.

## Privacy boundary and incomplete AI work

The owner confirmed their signed BAA covers direct Anthropic only, not Lovable's gateway. No chart text was sent to AI and no AI call was added or altered. Existing direct inference code was left unchanged. New model-generated spans and a trusted in-app regression runner were **not implemented**, as specified by the approved plan's processing-path blocker. Existing reviews without exact spans show “Verified evidence unavailable.” No new prompt can activate without trusted certification. The feature is therefore not fully release-ready.

## Files

`src/pages/admin/{QaReview,QaQueue,Prompts}.tsx`; `src/lib/{qa-quality,use-qa-timer}.ts`; `src/backend/fns/chart-review.server.ts` (note response validation only); backend AGENTS; `tools/ai_regression_score.ts`, `tools/ci_db_tests.sh`; `tests/{qa-quality,ai-regression-score}.test.ts`, `tests/sql/coder_quality.sql`; roadmap and memory.

## Exact live SQL

Applied once, do not rerun. Exact SQL copies:

- Drizzle `0069_coder_qa_quality_and_promotion` → `supabase-source/migrations/0071_coder_qa_quality_and_promotion.sql`
- Drizzle `0070_coder_qa_history_and_guard_consistency` → `supabase-source/migrations/0072_coder_qa_history_and_guard_consistency.sql`
- Drizzle `0071_coder_prompt_latest_certification` → `supabase-source/migrations/0073_coder_prompt_latest_certification.sql`

New tables have explicit grants and RLS. Sessions: own coder/assigned organization or admin; regression read: admin; regression writes: service only. Practice owner/member and sales cannot access coder-only data. No new secrets required. Note reads remain audit-logged before decryption/response.

## Checks

- 78 focused evidence/quality/scoring/service-access tests passed before final scoring hardening; final rerun recorded in task report.
- Pure SQL read verified Thursday 2026-10-29 → Tuesday 2026-11-03 deadline and exact 90%/95% thresholds; no practice records read or written for these checks.
- Synthetic intercepted browser journey passed A/E/R/N, required rejection reason, exact highlight and save readback at 390/1024/1440. Screenshots inspected; no horizontal overflow. This is not authentic signed-in verification. No synthetic database records created, so none require cleanup.
- Full disposable database promotion-bypass tests committed but not executed; authenticated coder/admin end-to-end, full WCAG assessment, real chart evidence generation and trusted runner remain blocked/unverified. No publishing.
