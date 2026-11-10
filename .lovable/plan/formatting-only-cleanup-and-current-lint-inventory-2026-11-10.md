# Formatting-only cleanup and current lint inventory

## Verified baseline

The quoted **8,774 formatting / 143 other errors are historical**, not the current state. A fresh full ESLint run found **0 formatting errors, 46 non-formatting errors and 52 warnings**. Earlier work already excluded generated integrations and formatted owned TypeScript. The saved historical reports do not contain a folder breakdown for the exact 8,774-error run; it cannot be reconstructed honestly from today's files.

| Current folder | ESLint formatting errors | Other errors | Separate Prettier files needing formatting |
|---|---:|---:|---:|
| `src/backend` | 0 | 0 | 0 |
| `src/components` | 0 | 1 | 1 (`report-rcm/report.css`) |
| `src/lib` | 0 | 0 | 0 |
| `src/pages` | 0 | 0 | 0 |
| `src/routes` | 0 | 0 | 0 |
| `src` direct files/data | 0 | 0 | 2 (`styles.css`, `workspace-theme.css`) |
| `supabase-source/functions` | 0 | 40 | 0 |
| `tests` | 0 | 5 | 0 |
| `tools` | 0 | 0 | 0 |
| root configuration / `drizzle/schema.ts` | 0 | 0 | 0 |
| **Total** | **0** | **46** | **3** |

ESLint counts individual rule violations. The separate Prettier check counts files, not individual formatting violations. Generated files are excluded, not claimed as formatted.

## Changes after approval

1. Preserve all existing ESLint rules and exact generated integration exclusions. Add installed/draft skill assets to both ignore lists; do not ignore handwritten app, security, financial, test or legacy function code.
2. Run one bounded Prettier pass on owned source/configuration files. Only the three CSS files currently need source formatting. This is whitespace/layout formatting only: no colors, CSS values, selector ordering, audit logic, settings, SQL, dependencies or feature switches change. Compare parsed CSS before/after to prove declarations and selectors are unchanged; stop that file if they differ.
3. Extend the existing lint-config test to assert asset exclusions while owned code remains checked and the formatting rule stays an error. Rerun full ESLint under two minutes and the separate source Prettier check. Run existing safe local tests; do not run database-backed tests against production.
4. Save fresh folder counts and every remaining error with file/line references in a dated report. Do not fix non-formatting errors during this task. Update the task record and roadmap.

**Tables / migrations / secrets:** none. **Pages / behavior:** no changes. **Publication:** none.

## Remaining non-formatting errors, ordered by review risk

All **46** are `@typescript-eslint/no-explicit-any`: values whose shape the type checker cannot verify. These labels set review priority; a lint error alone is not proof of a security hole or wrong dollars.

### High: financial, authorization and chart-data boundaries — 41

| File | Count | Current lines | Why review first |
|---|---:|---|---|
| `supabase-source/functions/run-audit/index.ts` | 13 | 28, 33, 132, 138, 153, 249, 264, 274, 284, 345, 366, 367, 367 | Legacy report/financial payload typing; preserve calculations and output equivalence. |
| `supabase-source/functions/chart-review/index.ts` | 14 | 37, 65, 71, 75, 125, 141, 145, 149, 213, 250, 252, 285, 286, 368 | Legacy chart validation and model output boundaries; needs synthetic equivalence tests. |
| `supabase-source/functions/tier2/index.ts` | 6 | 117, 121, 121, 132, 168, 263 | Legacy chart intake/crypto/join behavior; do not guess replacement types. |
| `supabase-source/functions/manage-users/index.ts` | 1 | 45 | Legacy user-management boundary; requires authorization tests. |
| `src/components/quality/DataQuality.tsx` | 1 | 30 | Masked export query shape; preserve paging/error handling. |
| `supabase-source/functions/run-audit/publish_lock_test.ts` | 6 | 11, 21, 41, 45, 45, 47 | Concurrency-test fakes; replacing types must not weaken lock or error assertions. |

### Medium: golden acceptance test typing — 5

| File | Count | Current lines | Risk |
|---|---:|---|---|
| `tests/engine_golden.test.ts` | 5 | 38, 39, 125, 133, 139 | Loosely typed expected/observed test data can conceal comparison mistakes; needs disposable fixed-clock acceptance. |

### Warnings, separate from the 46 errors

52 warnings remain and will not be suppressed or fixed in a formatting-only task. The previous 143-error inventory must not be presented as today's unresolved work.

## Rollback and acceptance

- Rollback: restore only this task's ignore/config-test edits and formatting changes from saved pre-change copies. No database rollback is needed.
- Acceptance: zero ESLint formatting violations; zero Prettier failures on the explicitly checked owned source set; identical parsed CSS; unchanged non-formatting error count; config tests and safe local tests pass.
- Not included: database/Docker acceptance, live account flows, AI regression, ledger reset, prompt creation or any earlier unfinished feature. No publication or switch changes.