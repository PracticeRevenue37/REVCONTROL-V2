# Admin AI test and controlled lint cleanup

## Boundaries

Read-only preflight confirms `uploads.accept_real=false`. Keep all other switches unchanged/OFF; no report publication, audit rerun, ledger writes, engine SQL/math, existing RLS, theme changes or app publication. No tables or migrations added. The AI connection-test flag is the only approved activation.

## 1. Admin connection test

- Use the existing authenticated, fresh-authenticator, logged switch-saving flow to enable only `ai_connection_test`; retain server-side admin/session/AAL2 enforcement. Do not bypass these checks with direct SQL. If an authorized session is unavailable, report the blocker and provide the existing admin steps instead of claiming activation.
- Button location: **Admin → Prompt versions (`/admin/prompts`) → Test connection**, immediately below the page heading; it is hidden while the flag is OFF. Clicking opens the authenticator-code confirmation. It uses a fixed non-patient ping, not a report republish.
- Verify admin access and non-admin refusal through existing safeguards; do not call the provider or republish a report merely to validate visibility.

## 2. Lint/format exclusions

Baseline measured today: **8,268 formatting errors, 138 other errors, 54 warnings**. All formatting errors are in generated integrations (6,270) or installed workspace assets (1,998).

Add these precise paths to both ESLint and Prettier ignores, without disabling any rule:

- `src/routeTree.gen.ts` (already ESLint-ignored; make both lists explicit)
- `src/integrations/supabase/auth-attacher.ts`
- `src/integrations/supabase/auth-middleware.ts`
- `src/integrations/supabase/client.server.ts`
- `src/integrations/supabase/client.ts`
- `src/integrations/supabase/cron-auth.ts`
- `src/integrations/supabase/previewAuthStorage.ts`
- `src/integrations/supabase/types.ts`
- `.workspace/skills/**` (installed workspace assets only; keep project-authored skills and app code covered)

Retain existing build/dependency/cache/migration exclusions. Verify handwritten code still receives all configured rules and uses `.prettierrc`. Target **0 formatting errors** on owned code; no formatting/theme edits to generated assets.

## 3. Risky errors: batches of at most 20

- Inventory every affected usage first; start with money, PHI and authentication paths. Preserve runtime expressions, validation, errors and permission checks; prefer type-only corrections.
- Read directory-specific AGENTS rules before modifying backend code. Do not rewrite audit calculations or SQL to satisfy lint.
- Run the full safe suite before batch 1, then after each batch. Expected prior baseline: **746 passed, 4 skipped, 0 failed**; establish a fresh baseline, not an assumed one. Additional regression tests may increase passes, but existing failures/skips must not change.
- Add focused synthetic regression tests whenever logic is touched; no hosted database tests or production fallback. Stop immediately on a failed/newly skipped existing test or unexplained baseline change and report it.
- Keep a batch manifest, exact lint counts and remaining blockers. Finish all safely correctable batches; leave any site requiring a behavior change explicitly blocked, not suppressed.

## 4. Follow-up summary and final evidence

Summarize every row of the launch follow-up report with status, blocker and approval:

| Item | Current status | Blocker | Approval needed |
|---|---|---|---|
| Formatting | Owned-source pass done; generated/vendor noise remains | Ignore-list update | Approved in this request |
| Risky lint | 138 errors remain | Per-site review and green batches | Approved for behavior-preserving fixes |
| AI health/outcomes | Code and synthetic tests done | Real provider test/persisted readback | Flag approved; other activation not approved |
| Backoff/retries/timeouts | Partial | Durable retries, circuit breaker, worker budget/concurrency | Separate SQL approval if needed |
| Admin metrics | Chart success/p95 recorded; cost unavailable | Verified prices, complete usage, signed-in readback | Pricing/schema decisions need approval |
| Injection/schema/PHI/provenance | Synthetic checks done | Allowed-path acceptance; de-identification not certified | No real-PHI disclosure approved |
| Playwright/dependency CI | Journeys/gates/artifacts retained | GitHub, staging, inbox, cleanup, credentials; CDN coverage | Infrastructure required |
| Accessibility | Limited browser/semantic checks passed | Contrast, tour focus, native actions/help, authenticated zoom audit | Theme/behavior changes need approval |
| Uploads over 50 MiB | Design only | Resource measurements, limits, future SQL | Approval before implementation |
| Golden/RLS/financial/retention | Blocked, unchanged | Docker, fixed clock, backup, rollbacks, SQL go, lossless ledger projection | Separate approval; purge remains dry-run only |
| Legal/staging checklist | Drafts retained | Owner/legal/vendor approval and covered external hosting | Owner/legal approval required |

Final report: lint before/after, ignored paths, changed files by batch, all test counts and skips, build signal, switch verification and unresolved risks. No secrets requested unless the existing approved admin flow proves unavailable; never request keys in chat.

## Files and tests

Known configuration files: `eslint.config.js`, `.prettierignore`; regression coverage: `tests/qa-lint-config.test.ts` and existing admin AI safeguards. Risky-code files will be selected from the fresh lint inventory per batch, after reading their full context. Update `roadmap.md` and launch evidence with results; no unrelated documentation or application changes.