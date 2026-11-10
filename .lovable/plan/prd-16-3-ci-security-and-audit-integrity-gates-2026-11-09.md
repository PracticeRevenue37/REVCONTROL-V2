# PRD 16.3 — CI security and audit-integrity gates

## Scope and safeguards

- Extend the existing checks rather than build a second test system.
- No application pages, tables, migrations, engine SQL, audit math, golden expected values, existing RLS, themes or shared UI changes.
- Keep all new feature switches OFF. No publishing or production testing. Real uploads were confirmed OFF.
- Run security mutations only in a disposable local CI database. Staging journeys use generated synthetic records and their own accounts, never Summit or production.

## 1. Pull-request checks and disposable database

- Keep frozen dependency installation, typecheck, lint and the parser/insight/report-builder unit suites on every pull request; make their coverage and failures explicit.
- Start a fresh local database with `supabase start`, apply every numbered migration unchanged, then run the RLS tests, full role isolation matrix, audiology rules and generated golden engine audit.
- Require both successful process exit and assertion results; distinguish database startup, migration and test failures.
- Preserve per-file results and artifacts even when a later test fails; always stop and discard the disposable stack.
- Expand golden comparison to the applicable figures in `docs/golden_expected.json`, without changing the fixture or calculations.
- Add disposable negative controls: deliberately weaken a representative test-only RLS policy and verify the real isolation test rejects it; introduce a controlled golden-total mismatch and verify the same comparison rejects it with expected/actual values. Restore/discard controls before normal tests. Never edit production policies or engine SQL.

## 2. Staging end-to-end journeys

- Reuse the existing Playwright staging runner for signup → profile → providers → BAA → generated uploads → questionnaire → queued audit → report → PDF.
- Verify signup through an isolated verification-email inbox, rather than silently confirming accounts through privileged access.
- Exercise admin QA accept, edit and reject through the normal authenticated flow, preserving staff two-step security.
- Ask Audit Guide “What is my next step?” and assert a meaningful actionable response, not merely nonempty text.
- Verify the actual supported PDF output, including a valid nonempty PDF, rather than only intercepting print invocation.
- Track this run's users, organization, files/storage and audit records; cleanup in all outcomes and verify removal. Missing cleanup permissions or leftover records fail the check.
- Fail closed unless the app and database are a verified isolated staging pair. Never use production as a fallback or bypass CAPTCHA, BAA or MFA checks.

## 3. AI regression

- Reuse the fixed synthetic encounters and expected-code scoring tests.
- On chart-review prompt, shared model or relevant execution-path changes, evaluate the candidate code/prompt against staging using the existing authorized direct Anthropic path, never real chart data.
- Require E/M agreement ≥90% and procedure-code agreement ≥95%, with concrete threshold-boundary unit tests.
- Fail when required staging/AI configuration is absent; report an intentional “not required” only when relevant AI files did not change.
- Keep generated model output out of public PR comments; publish aggregate scores and fixed failure codes only.

## 4. Pull-request summary and acceptance

- Post a short per-check PASS / FAIL / BLOCKED summary with links to artifacts. Cancelled or unexpectedly skipped required jobs cannot produce a green summary.
- Handle fork PRs without exposing staging secrets or executing untrusted PR code with privileged comment credentials.
- Run the full local unit suite and new guard/threshold tests. GitHub must demonstrate normal green checks plus failed RLS and golden negative controls before acceptance is claimed.

## Technical files

Expected changes: `.github/workflows/ci.yml`, `tools/ci_db_tests.sh`, `tools/ci_golden_engine.ts`, `tools/staging_e2e.py`, `tools/ai_regression.ts`, their focused test helpers/fixtures, and CI/staging documentation, `AGENTS.md`, `docs/PROJECT_RECORD.md`, `roadmap.md`. Reuse the existing synthetic generator and SQL suites; add only minimal disposable test controls as needed. No migration SQL to apply.

## Dependencies and limits

Docker is unavailable in this sandbox: disposable database acceptance runs on GitHub, not here. Staging requires a separate app/backend, verification inbox, authorized test-user/MFA setup and repository secrets. AI regression uses provider calls and may incur usage charges; no such calls will run here before staging access and authorization are verified. Missing dependencies remain BLOCKED, never passed. Repository branch protection must require the CI summary check to prevent merging failed checks; verify if access permits, otherwise document the required setting.

Implementation starts after your “go”; backup confirmation does not authorize unrelated database changes.
