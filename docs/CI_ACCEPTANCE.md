# PRD 16.3 — CI acceptance

## Automatic offline checks — 13 November 2026

- `.github/workflows/offline-tests.yml` (**Offline tests**) runs on every push and pull request, on all branches. View results under GitHub **Actions → Offline tests**, or a pull request's **Checks** tab.
- Frozen Bun install includes pinned Vitest and TypeScript native-preview runners. Separate jobs run the full Vitest/Bun suites (plus offline Python checks) and `tsgo --noEmit`; test/type-check commands execute in a fresh network namespace with no network access or database services. No repository secrets are referenced and checkout credentials are not persisted. Package installation still needs public registry access before test isolation.
- Database-dependent tests stay skipped, never counted as passes. An offline green result is not proof of RLS, golden engine, hosted journeys, email delivery or AI acceptance.
- Existing `ci.yml` and `migrations.yml` are now **workflow_dispatch only**. Their database/staging checks are preserved for deliberate manual runs; dependency security automation is unchanged. Manual CI takes a base branch for its diff and writes its summary in Actions without requiring a pull request.
- GitHub execution and branch-protection settings are not locally verified. If **Post pass/fail summary** is currently required, it no longer runs automatically: select **Full offline test suite** and **Type check** as automatic required checks, while retaining separately reviewed integration acceptance before release.

## Manual integration gates (previously automatic)

Local verification for the offline workflow: **1,188 Vitest + 6 Bun + 13 Python = 1,207 passed, 19 skipped, 0 failed**. Includes five workflow safety tests; YAML syntax and frozen-lockfile install pass. Local network-namespace isolation and the GitHub-hosted type-check/run remain unverified; the workflow enforces isolation on GitHub's Ubuntu runner. No database tests, AI calls or publishing performed.

- Manual CI: frozen install, typecheck, changed-source lint, full unit suites, then disposable database migrations/RLS/isolation/audiology/golden checks.
- SQL checks require exit zero AND their success marker where defined. Per-file output is retained in `database-results`; failure halts golden execution. CLI startup failure is not claimed to be a proven migration defect.
- The real RLS suite is rerun with a deliberately permissive **local-only** organizations SELECT policy, inside its rollback transaction. Success requires the specific cross-practice assertion to reject it; unrelated SQL errors do not count as proof.
- Nov9 correction: the old comparator had30 checks, not31. Approved preview comparator now enumerates **45 numeric fixture figures**,3 date/scope checks and a headline invariant (49 total); each numeric figure has a changed-value rejection test. Fixture adds only `as_of=2026-09-15`, preserving all existing dollars/periods. Engine observations/provider counts are required; missing fields fail. SQL date must match as_of before user/upload/audit creation. Docker clock injection is not implemented/verified; CI will fail closed with GOLDEN_CLOCK_BLOCKED until the disposable database clock is provisioned. No golden engine pass is claimed.
- Required skipped/cancelled jobs fail the final summary. AI may be “not required” only after successful change detection. Forks do not receive staging secrets; their missing staging acceptance stays non-green. PR comments use a separate no-checkout job with narrowly scoped write permission; forks may only receive an Actions summary.

## Isolated staging requirements (not provisioned here)

The GitHub `staging` environment must point to a separate synthetic-only app/backend. The backend must already have `env.is_staging=true`; no tool sets it as a fallback. The E2E job also needs:

- `STAGING_APP_BACKEND_URL`: paired backend declaration (the workflow uses the staging backend secret).
- `STAGING_IS_DISPOSABLE=1`: explicit disposable confirmation.
- `STAGING_EMAIL_INBOX_DIR`: absolute private runner directory, outside the checkout, populated by the isolated mail sink. For each `e2e-owner-<tag>@example.test` signup, write `<email>.json` containing `to` and the **actually delivered** `verification_url`. Never fabricate a link or auto-confirm the owner.
- `STAGING_CLEANUP_SCRIPT`: absolute executable outside the checkout, provisioned independently by the staging operator. It receives one JSON manifest filename with generator marker, run tag, exact user IDs, org ID and run ID. It must verify these synthetic identities belong to this run, cancel only their queued jobs, remove only their storage/data including signed BAA artifacts, and verify no leftovers. It must return nonzero if incomplete, missing permissions or the target is not staging. No blanket reset and no audit-chain mutation. The runner independently verifies core table/user removal; storage and remaining indirect rows require the adapter's verified cleanup. This adapter is deliberately **not invented** here because the existing API does not safely provide full scoped cleanup.
- Staging setup must permit generator NPIs through its existing test-only configuration, have an internal staff organization for the existing staff helper, and prepare at least three synthetic open QA findings tied to this run (Tier 1 by itself does not produce the Tier 2 QA fixture). Test-only privileged fixtures are not a substitute for normal UI decisions.
- Staff use normal MFA enrollment/verification, not forged sessions. Turnstile must be genuinely testable under the staging setup; no CAPTCHA bypass.
- The staging deployment must contain the PR revision under test. A shared stale deployment is not valid evidence.

PDF verification exercises the product's existing password-gated **print-to-PDF** path and validates the generated PDF header/EOF/content length. No downloadable server response is invented or claimed.

## AI candidate regression

For chart-prompt changes, stage an inactive candidate through the existing approved admin process; set `STAGING_CANDIDATE_PROMPT_ID` and commit `tests/fixtures/chart-review-candidate.json` containing the exact `body` and execution `model` under review. The runner fails unless the staging candidate matches both. Do not commit credentials or chart data. Shared execution-model changes use the shared model from PR code, not old prompt model metadata.

Only fixed synthetic encounters run, sequentially through the existing direct Anthropic account. E/M ≥90% and procedure ≥95% use **unrounded** percentages. Missing calls, malformed output, empty denominator, below-target scores and stale candidates fail. No prompt activation/certification or feature switch is performed by this runner. Provider usage costs apply when GitHub executes the enabled job.

## Evidence still required

- Run a GitHub PR: normal database suites green; RLS negative control rejects the known leak; golden comparator rejects the changed output. Docker is absent here, so no database pass is claimed.
- Staging owner/admin/Guide/PDF/cleanup and actual AI regression must run with provisioned dependencies. They have not run here.
- Require **Post pass/fail summary** in repository branch protection, disallow bypass, and protect the staging environment/secrets. Repository settings were not accessible/changed here.
- Run all lint/typecheck jobs on GitHub; local build status is not a substitute.

## 9 Nov 2026 local results

Full suites: 592 Vitest + 6 Bun + 6 Python = **604 passed, 9 skipped, 0 failed**. Five skipped Bun golden cases and four skipped Vitest DB cases are not acceptance evidence. Focused safety/comparator/threshold tests pass; shell syntax passes; preview build OK. No migrations, SQL application, production writes, AI calls, switches or publication.

Changed files: `.github/workflows/ci.yml`; `tools/{ci_db_tests.sh,ci_golden_engine.ts,golden-compare.ts,staging_e2e.py,staging_e2e_checks.py,ai_regression.ts,ai_regression_score.ts}`; `tests/{ci-golden-compare.test.ts,ci-summary.test.ts,staging_e2e_checks_test.py,ai-regression-score.test.ts}`; `AGENTS.md`, `docs/{ENVIRONMENTS.md,CI_ACCEPTANCE.md,PROJECT_RECORD.md}`, `roadmap.md`, archived approved plan. Protected application/engine/migration/RLS/theme/shared-component files unchanged.
