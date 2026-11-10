# Launch follow-up — 10 November 2026

## Delivered and verification

`uploads.accept_real` read-only check returned false before implementation. No database mutations, migrations, switch changes, secrets, provider calls or publication. Engine SQL, math, the13checks, RLS, golden data and theme/CSS files were not changed.

- **Isolated formatting-only phase:** one pass read/snapshotted661 eligible files, changed154. AST comparison of all37 changed executable JS/TS files showed zero structural changes. Full safe suites matched **727passed /4skipped /0failed**, preview buildOK. Exact manifest: `FORMATTING_ONLY_FILES_2026-11-10.md`. Generated clients/types, workspace-installed assets, SQL, CSS/theme and lockfiles excluded; this is not a claim that protected sources are formatted. Archived plans/documentation were also formatted, no content decisions changed.
- **Safe lint:** SupportDesk query binding `let`→`const`; no initializer removed. The existing unused-vars rule was already OFF and remains unchanged: there were no reported unused-import/variable errors in the143. Strict validator replacement removes four explicit-any sites as part of approved schema work; no broad financial/PHI typing rewrite.
- **AI:** shared strict bounded DTO schemas reject malformed arrays, nonfinite confidence, reserved metadata, coercion and extra prose. Server-owned untrusted-data policy and JSON-serialized chart input; final outbound email/phone/address residual checks fail closed, while original ingest stripping remains. Regex checks are defense-in-depth, not certified de-identification.
- **Outcomes/provenance:** record terminal accepted-output success rather than HTTP200. Rejected numeric narratives and fixed-code provider failures remain unavailable; attempted model/promptID/version retained. Review persistence must succeed before creating findings. No raw provider/exception text stored in new failure paths.
- **Timeout/retry:** fallback and retry share one abort signal per operation (chart120s, narrative60s); credential/disclosure failures do not retry. Existing preflight1/5/15/60min backoff retained; first-failure alert uses a stable key rather than a timestamp. Complete three-retry durable policy, actual-call breaker integration and strict40s worker budget remain incomplete; no claim of full retry acceptance.
- **Admin metrics:** recorded chart-review success denominator and nearest-rank p95, labeled30-day recorded samples. Cost unavailable because versioned prices and complete narrative/failed-call usage are not verified. Combined event label corrected to DirectAI; health still uses existing shared source. Public no-calls label aligned. Admin signed-in metric readback not verified.
- **CI:** existing authentic staging Playwright and vulnerability gates retained, PHI-free result artifacts added. Real GitHub runs/branch protection not verified. Production dependency scan: no known advisories in41registry packages; pinned SheetJS CDN tarball not covered. No packages upgraded.
- **Accessibility skill:**36public width/scheme audits (390/1024/1440; light/dark/system browser preferences; home/login/free-audit/sample). Initial `/example-report` target was a nonexistent page and was discarded. Actual sample found nested main, corrected alongside API docs; final sample main=1 at all3widths, appendix search works/nooverflow/no pageerrors. Report-type/column/role control names added; nested table key events no longer invoke row action. Existing QA keyboardA/E/Rreason/N passed9/9 synthetic combinations. Actual account theme persistence is not established by browser scheme preference.
- **Large uploads:** `UPLOADS_OVER_50MB_DESIGN.md`; design only, current cap retained.

## Lint before / after

| Rule | Before | After |
|---|---:|---:|
| prettier/prettier |8759 |8268 |
| no-explicit-any |120 |116 |
| no-control-regex |7 |7 |
| no-irregular-whitespace |10 |10 |
| no-useless-escape |5 |5 |
| prefer-const |1 |0 |
| **Non-formatting errors** |**143** |**138** |
| **Warnings** |**54** |**54** |

**Lint FAIL:** remaining formatting entirely protected generated integrations (6270) and installed workspace assets (1998). Do not edit these automatically or silently suppress their rules. Risky non-formatting errors and warning file/line inventory: `LINT_DEFERRED_2026-11-10.md`. Includes116any,7control-regex,10Unicode-whitespace,5escape errors plus10hook dependency/38export warnings. Await per-site approval for behavior-sensitive changes; theme hook untouched. Recount after generated/platform fixes because positions may change.

## Final tests

| Suite | Result |
|---|---|
| Full safe Vitest |728passed,4skipped,0failed |
| Bun parser/frontend safety |6passed,0failed |
| Python staging production-refusal guards |6passed,0failed |
| Node SFTP safety |6passed,0failed |
| **Total** |**746passed /4skipped /0failed** |
| Synthetic coder keyboard |9/9width/theme scenarios |
| Report/public browser |Measured as above; not complete WCAG certification |
| Latest preview build signal |buildOK at08:46:05UTC |

New tests account for19 additional passes after the formatting-only727baseline. Docker DB/RLS/golden/clock, authentic staging signup→report/PDF/Guide/QA, real Anthropic and admin persisted metrics were NOTRUN. No hosted fallback.

## Admin Test connection

Ready in code, default-OFF. Existing Admin>Prompt versions button is hidden while `ai_connection_test` isOFF. Handler verifies admin/session/AAL2/fresh authenticator, sends fixed non-patient ping with active narrative model, logs request/result, never clears run health/backoff. Eight Admin safeguard tests pass in final full suite. Actual new key and browser flow remain unverified; Fiza can separately approve **only this flag** for a controlled admin test. No flag enabled or AI call here.

## Phased table

| Item | Status | Blocked by | Needs additional approval? |
|---|---|---|---|
| Formatting-only phase /727baseline |Done for eligible sources |Protected generator/workspace formatting remains |Yes for supported remediation boundary |
| Safe lint / risk inventory |Done;138errors remain |Risky sites listed individually |Yes |
| One health source / terminal outcomes |Code+synth tests done |Real provider and persisted readback |Yes for provider test |
| First-failure/backoff/timeout |Partial |Durable retries, actual-call breaker/worker deadline and concurrency acceptance |Yes ifSQLneeded |
| Admin success/p95/cost |Recorded chart samples done; cost unavailable |Verified price mapping/complete usage and signed-in readback |Yes for pricing/schema |
| Injection/schema/PHI/provenance |Code+synth tests done |Real allowed-path acceptance; no de-identification certification |Yes for disclosure/realPHI; none authorized |
| Playwright+dependencyCI |Existing journeys/gates+artifacts retained |GitHub/staging/inbox/cleanup/credentials; CDN scan limitation |Infrastructure needed |
| Accessibility |Semantic fixes+limited browser pass |Homepage/login contrast; tour focus containment; native row actions/disabled-button help; zoom/full authenticated audit |Yes for color/theme or behavior-sensitive rewiring |
| >50MiB upload design |Done, no build |Limits/resource measurements/exact futureSQL |Yes before build |
| Golden/RLS/financial/retention |Unchanged blocked |Docker/clock/backup/fullrollback/SQLgo/losslessIdentifiedprojection |Yes |
| Legal drafts/staging checklist |Previous drafts retained |Owner/legal/vendor and external covered hosting |Yes |

## Files changed after the separate formatting phase

Application: `src/lib/ai-output.ts`, `src/lib/ai-metrics.ts`, `src/backend/fns/chart-review.server.ts`, `src/backend/fns/run-audit.server.ts`, `src/backend/fns/admin-control.server.ts`, `src/backend/fns/_shared/disclosure.server.ts`, `src/backend/fns/AGENTS.md`, `src/lib/admin/control-center.ts`, `src/components/admin/ControlCenter.tsx`, `src/components/support/SupportDesk.tsx`, `src/pages/public/Status.tsx`, `src/types.ts`, `src/components/report-rcm/Report.tsx`, `src/pages/public/ApiDocs.tsx`, `src/pages/portal/ColumnMap.tsx`, `src/pages/admin/Users.tsx`, `src/components/ui/Table.tsx`.

Tests/CI: `tests/ai-output.test.ts`, `tests/ai-metrics.test.ts`, `tests/ai-connection.test.ts`, `tests/disclosure.test.ts`, `.github/workflows/ci.yml`, `.github/workflows/security.yml`.

Records: `docs/PROJECT_RECORD.md`, `roadmap.md`, this report, formatting and lint manifests, upload design, approved archived plan. RootAGENTS note could not fit its budget; architecture rule saved in backend-functionsAGENTS instead. Temporary browser/test evidence stays under`/tmp`; no secrets/rawDOM exported.

**SQL/migrations to run: none from this slice. Secrets requested: none.** Pending SQL register remains authoritative/unapplied. No feature activation or publication; unresolved lint and acceptance prevent launch-ready claims.