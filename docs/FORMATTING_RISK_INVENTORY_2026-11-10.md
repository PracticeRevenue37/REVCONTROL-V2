# Formatting and lint risk inventory — 10 November 2026

The requested 8,774 formatting / 143 non-formatting totals are historical. Fresh before and after runs both found **0 ESLint formatting errors, 46 other errors and 52 warnings**. The exact historical per-folder breakdown is unavailable; no historical counts were invented.

## Folder counts (current)

| Folder | Formatting errors | Other errors | Warnings |
|---|---:|---:|---:|
| `(root)` | 0 | 0 | 0 |
| `drizzle` | 0 | 0 | 0 |
| `src` | 0 | 0 | 0 |
| `src/backend` | 0 | 0 | 0 |
| `src/components` | 0 | 1 | 25 |
| `src/data` | 0 | 0 | 0 |
| `src/lib` | 0 | 0 | 14 |
| `src/pages` | 0 | 0 | 12 |
| `src/routes` | 0 | 0 | 0 |
| `supabase-source` | 0 | 40 | 0 |
| `tests` | 0 | 5 | 1 |
| `tools` | 0 | 0 | 0 |

## Formatting-only changes

A single bounded Prettier pass checked 548 owned linted/source files, including the three CSS files that previously failed the separate check. Only `src/styles.css`, `src/workspace-theme.css` and `src/components/report-rcm/report.css` needed source formatting. PostCSS before/after parse trees matched after normalizing equivalent numeric spellings, hexadecimal case, quotes and optional punctuation whitespace. Selectors, rule/declaration order, values, importance, at-rules and comments were checked. No theme values or behavior were intentionally changed.

Generated integration and route-tree exclusions remain exact. Installed/draft skill assets are excluded in both ignore lists. Handwritten code, legacy functions and golden tests remain linted; no rule was disabled.

## Every remaining error, by review priority

All 46 errors are `@typescript-eslint/no-explicit-any` (values whose shape the type checker cannot verify). Priority is not proof of a vulnerability.

### High

| File | Line:column | Rule |
|---|---|---|
| `src/components/quality/DataQuality.tsx` | 30:82 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/chart-review/index.ts` | 37:35 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/chart-review/index.ts` | 65:42 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/chart-review/index.ts` | 71:41 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/chart-review/index.ts` | 75:42 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/chart-review/index.ts` | 125:28 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/chart-review/index.ts` | 141:52 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/chart-review/index.ts` | 145:43 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/chart-review/index.ts` | 149:14 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/chart-review/index.ts` | 213:39 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/chart-review/index.ts` | 250:15 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/chart-review/index.ts` | 252:12 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/chart-review/index.ts` | 285:50 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/chart-review/index.ts` | 286:49 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/chart-review/index.ts` | 368:13 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/manage-users/index.ts` | 45:13 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/run-audit/index.ts` | 28:31 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/run-audit/index.ts` | 33:60 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/run-audit/index.ts` | 132:30 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/run-audit/index.ts` | 138:30 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/run-audit/index.ts` | 153:19 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/run-audit/index.ts` | 249:54 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/run-audit/index.ts` | 264:47 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/run-audit/index.ts` | 274:54 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/run-audit/index.ts` | 284:57 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/run-audit/index.ts` | 345:49 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/run-audit/index.ts` | 366:46 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/run-audit/index.ts` | 367:54 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/run-audit/index.ts` | 367:62 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/run-audit/publish_lock_test.ts` | 11:13 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/run-audit/publish_lock_test.ts` | 21:17 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/run-audit/publish_lock_test.ts` | 41:16 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/run-audit/publish_lock_test.ts` | 45:44 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/run-audit/publish_lock_test.ts` | 45:54 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/run-audit/publish_lock_test.ts` | 47:28 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/tier2/index.ts` | 117:8 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/tier2/index.ts` | 121:11 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/tier2/index.ts` | 121:19 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/tier2/index.ts` | 132:15 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/tier2/index.ts` | 168:8 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/tier2/index.ts` | 263:13 | `@typescript-eslint/no-explicit-any` |

### Medium

| File | Line:column | Rule |
|---|---|---|
| `tests/engine_golden.test.ts` | 38:11 | `@typescript-eslint/no-explicit-any` |
| `tests/engine_golden.test.ts` | 39:12 | `@typescript-eslint/no-explicit-any` |
| `tests/engine_golden.test.ts` | 125:51 | `@typescript-eslint/no-explicit-any` |
| `tests/engine_golden.test.ts` | 133:47 | `@typescript-eslint/no-explicit-any` |
| `tests/engine_golden.test.ts` | 139:52 | `@typescript-eslint/no-explicit-any` |

High priority: legacy financial publishing (13), chart output validation (14), Tier 2 intake (6), user management (1), masked paged exports (1), publication lock-test fakes (6): **41**. Medium: golden acceptance-test typing: **5**. Preserve calculations, authorization, validation, error handling and concurrency assertions when fixing these in a separate task.

## Checks and rollback

- Full safe Vitest: **775 passed / 4 skipped / 0 failed**, 124 test files.
- Bun parser/client-boundary tests: **6 passed / 0 failed**.
- Focused lint-config tests: **3 passed** (also included in the full suite).
- Separate Prettier source check: **all matched files pass**.
- Full ESLint: **0 formatting / 46 other errors / 52 warnings**; fails overall because the 46 errors remain.
- CSS equivalence: **3/3 pass**. Preview build: OK.
- Rollback: restore only this task’s ignore additions, lint-test additions and three CSS pre-format copies; no database rollback. Pre-format copies are temporary sandbox evidence, not a durable backup.
- Files changed: `eslint.config.js`, `.prettierignore`, `tests/qa-lint-config.test.ts`, the three CSS files, this report, `roadmap.md`, `docs/PROJECT_RECORD.md`.
- No SQL, migrations, secrets, settings, switches, audit math, engine SQL or publication changes.

Not checked: database/Docker golden acceptance, legacy Deno acceptance or genuine authenticated workflows. The existing 52 warnings were not fixed or suppressed. Other previously open feature work remains outside this request.
