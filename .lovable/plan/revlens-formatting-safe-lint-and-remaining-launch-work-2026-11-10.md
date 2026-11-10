# REVLENS — formatting, safe lint and remaining launch work

## Boundaries

Keep every switch OFF; do not publish, change the theme, engine SQL, audit math, the 13 checks, golden dollars or existing RLS. No database changes in this plan. Reverify `uploads.accept_real` before implementation; stop if ON or the correct backend cannot be verified. Use synthetic tests only.

This is the short pre-code plan required by the house rules. The previously approved launch plan remains the scope; this plan sequences the new formatting/lint work and its remaining non-database items.

## Phased status table

“Approval” means an additional decision beyond approval of this plan.

| Phase / item                               | Status now                                                                | Blocked by / next work                                                                                                                                                                                                                                                     | Approval needed?                                     |
| ------------------------------------------ | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| 1. Whole-codebase formatting-only pass     | Not run in this task                                                      | One isolated formatter pass; no logic edits. Capture exact file manifest and verify unchanged executable semantics; exclude generated/managed files and locked SQL.                                                                                                        | No after plan go                                     |
| 1. Same full safe suite and preview        | Last recorded 727 passed / 4 skipped; not rerun here                      | Rerun the same Vitest, Bun, Python and Node suites immediately after formatting; stop on any failure. Check preview build log.                                                                                                                                             | No                                                   |
| 2. Lint inventory                          | Fresh: 8,759 formatting + 143 other errors; 54 warnings                   | Save rule counts and every risky file/line after formatting changes line numbers.                                                                                                                                                                                          | No                                                   |
| 2. Safe lint fixes                         | Not started                                                               | One `prefer-const` error is a candidate. Inspect simple typing/unused symbols before removal; unused-vars is already OFF, so there are no reported unused-variable errors in the 143. Preserve effectful initializers. No new rule suppression.                            | No for demonstrated behavior-preserving fixes        |
| 2. Risky lint                              | Deferred                                                                  | 120 explicit-any errors, 7 control-regex, 10 irregular-whitespace, 5 escape errors; 10 hook-dependency warnings. Inspect and list money/PHI/security behavior risks rather than rewriting blindly. Some regexes already have security tests. Theme hook remains untouched. | Yes, per-item approval                               |
| 3. One AI health source                    | Existing shared direct-outcome helper; complete consumption audit pending | Reconcile Admin and health endpoint with completed direct chart/summary outcomes; never equate a configured key or test ping with healthy runs.                                                                                                                            | No for approved code work                            |
| 3. First-failure alert, backoff, timeout   | Existing safeguards partial; summary 60s timeout present                  | Reuse queue pauses, bounded retry counters and deduped fixed-code alerts; test exact attempts, timeouts and no PHI. Durable counters needing SQL are proposal-only.                                                                                                        | Yes only for SQL or real provider calls              |
| 3. Admin success rate / p95 / cost per run | Partial aggregate scaffolding; retained evidence not yet reconciled       | Derive from actual outcomes, latency and token/price evidence. Missing data means unavailable, never fabricated zero. No theme/layout redesign.                                                                                                                            | Yes if schema or new pricing configuration required  |
| 3. Injection guard / strict schema         | Existing validation partial                                               | Review chart producer and shared validators; delimit untrusted notes, reject malformed output and fabricated spans; adversarial synthetic tests.                                                                                                                           | No for approved non-DB changes                       |
| 3. PHI stripping                           | Existing direct-provider de-identification boundary                       | Strengthen fail-closed tests and preserve clinical text. Chart text must never use Lovable AI gateway; real PHI remains blocked without covered hosting and verified agreements.                                                                                           | Yes for any disclosure expansion; none proposed      |
| 3. Model / prompt provenance               | Active prompt is existing model source                                    | Verify attribution on every success/failure output using existing fields; no model activation/change.                                                                                                                                                                      | Yes if persisted fields require SQL                  |
| 4. Playwright end-to-end CI                | Existing guarded staging framework                                        | Extend authentic synthetic signup/upload/report/PDF/QA/Guide flows and CI artifacts. Local interception is regression evidence, not staging acceptance.                                                                                                                    | No for scripts; staging setup required               |
| 4. Dependency scan in CI                   | Existing high/critical workflow; fresh production scan completed          | Verify Bun/CDN coverage and retained artifacts; scan found no known advisories in 41 registry production dependencies, but pinned SheetJS CDN tarball was not checked. Actual GitHub run unverified.                                                                       | No; upgrades separately reviewed                     |
| 4. Accessibility                           | Partial pass; remaining contrast findings recorded                        | Capture current preview, audit labels/focus/landmarks/targets and dynamic announcements; test 390/1024/1440 and three themes. Fix semantics within existing design; report contrast fixes that would change frozen theme.                                                  | Yes for theme/color changes; not proposed            |
| 4. Uploads over 50 MB                      | Design document pending                                                   | Private resumable parts, integrity/tenant checks, bounded scanning/parse, atomic import and one-job queue. Keep existing cap; no implementation.                                                                                                                           | No for design; yes for future build                  |
| 5. Financial soft-delete / restore         | Blocked; practice removal still paused                                    | Provenance-safe future-audit exclusion, complete rollback, backup timestamp and disposable acceptance.                                                                                                                                                                     | Yes: separate SQL go                                 |
| 5. Ledger identity / reconciliation        | Blocked                                                                   | Lossless payment/status history and Identified before/after proof; no guessed merge.                                                                                                                                                                                       | Yes: separate SQL go                                 |
| 5. 90-day retention                        | Proposal and dry-run only                                                 | Complete safe lifecycle review; no purge.                                                                                                                                                                                                                                  | Yes: separate SQL go                                 |
| 5. Golden / RLS / isolated acceptance      | Comparator local coverage exists; actual DB tests unverified              | Docker/GitHub staging and verified golden PostgreSQL clock; no live fallback.                                                                                                                                                                                              | Infrastructure needed; SQL approval remains separate |
| 5. Legal drafts / staging checklist        | Five drafts and checklist delivered                                       | Legal/vendor approval, covered external hosting, domain/email/Stripe prerequisites and genuine staging evidence.                                                                                                                                                           | Yes from owners                                      |

## Fresh lint breakdown

| Error rule                           |   Count |
| ------------------------------------ | ------: |
| `prettier/prettier`                  |   8,759 |
| `@typescript-eslint/no-explicit-any` |     120 |
| `no-control-regex`                   |       7 |
| `no-irregular-whitespace`            |      10 |
| `no-useless-escape`                  |       5 |
| `prefer-const`                       |       1 |
| **Non-formatting errors**            | **143** |

Warnings: 38 component-export warnings, 10 hook-dependency warnings and 6 configuration/ignored-file warnings. Do not silently suppress them. Formatting may eliminate some whitespace diagnostics; recount after each isolated phase.

## Admin Test connection readiness

The button and handler exist. Fresh tests: **24 passed / 0 failed** across connection, active-prompt and Admin safeguards. The handler requires admin role, valid session, two-step sign-in, fresh authenticator code and the `ai_connection_test` flag; it logs request/result and sends a fixed non-patient probe using the active narrative model. It cannot clear run-health/backoff gates.

**Ready in code for a controlled admin test; actual new-key connectivity and signed-in browser operation are not yet verified.** The button is hidden while the flag is OFF. Enabling only this flag requires Fiza's separate explicit approval, and is not part of this plan. No provider call has been made.

## Technical scope and verification

- Tables/migrations: **none added or applied**. Reuse flags, prompts, queue and aggregate telemetry. Any missing persistence gets a complete separate SQL proposal, not a workaround.
- Formatting phase: formatter-supported handwritten source/config/docs; preserve auto-generated clients/route tree, lockfiles, dependencies, migration/engine SQL and theme assets. Read all candidate contents before rewriting. Keep the formatting manifest distinct from subsequent logic changes.
- Safe-lint phase: inspected reported sites and their consumers/tests; smallest behavior-preserving changes. Risk inventory includes exact post-format file/line and reason for deferral.
- Approved launch code: existing `src/backend/fns/` AI/health/observability producers, `src/lib/` validators/metrics, existing Admin screens, `.github/workflows/`, guarded staging tools and focused tests. Reuse existing components and architecture.
- Report after each phase: files changed, before/after lint rule counts, exact suite results, preview signal, scan limitations and blocked work. Stop on failing tests/build; if only explicitly deferred risky lint remains, report that limitation rather than claim CI is green.

## Next action

Reply **go** to start the isolated formatting-only phase, followed by its full-suite verification. Risky lint, SQL, flag activation, provider calls and publication remain separately gated.

Skipped so far: all application edits, formatting, database operations and publication. Current 727 total is historical; only the 24 focused tests were rerun here.
