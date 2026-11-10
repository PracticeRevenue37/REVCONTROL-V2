# Remaining semantic lint inventory — 9 November 2026

155 errors, not fixed. Risk labels are review priority, not proof of vulnerability. Full lint finishes in 32 seconds but fails; 54 warnings remain. Counts include repository tooling, not just application code.

## Rule totals

| Rule                                       | Count |
| ------------------------------------------ | ----: |
| `@typescript-eslint/no-explicit-any`       |   127 |
| `no-control-regex`                         |     7 |
| `no-unsafe-finally`                        |     1 |
| `no-irregular-whitespace`                  |    10 |
| `no-useless-escape`                        |     5 |
| `@typescript-eslint/no-unused-expressions` |     3 |
| `prefer-const`                             |     1 |
| `react-hooks/rules-of-hooks`               |     1 |

## High review priority (12)

| File                                             | Line | Rule                                       |
| ------------------------------------------------ | ---: | ------------------------------------------ |
| `src/backend/fns/connectors/types.ts`            |   46 | `no-control-regex`                         |
| `src/backend/fns/connectors/types.ts`            |   57 | `no-control-regex`                         |
| `src/backend/fns/email-delivery.server.ts`       |   60 | `no-control-regex`                         |
| `src/backend/fns/mfa.server.ts`                  |  202 | `no-unsafe-finally`                        |
| `src/backend/fns/start-audit.server.ts`          |  191 | `@typescript-eslint/no-unused-expressions` |
| `src/lib/file-security.ts`                       |  100 | `no-control-regex`                         |
| `src/lib/file-security.ts`                       |  109 | `no-control-regex`                         |
| `src/lib/file-security.ts`                       |  153 | `no-control-regex`                         |
| `src/lib/upload-archive.ts`                      |   90 | `no-control-regex`                         |
| `src/pages/portal/Baa.tsx`                       |   64 | `@typescript-eslint/no-unused-expressions` |
| `src/routes/admin.product.tsx`                   |   20 | `react-hooks/rules-of-hooks`               |
| `supabase-source/functions/start-audit/index.ts` |  152 | `@typescript-eslint/no-unused-expressions` |

## Type-safety review (127)

| File                                                       | Line | Rule                                 |
| ---------------------------------------------------------- | ---: | ------------------------------------ |
| `src/backend/fns/_shared/alerts.server.ts`                 |  124 | `@typescript-eslint/no-explicit-any` |
| `src/backend/fns/_shared/alerts.server.ts`                 |  215 | `@typescript-eslint/no-explicit-any` |
| `src/backend/fns/admin-control.server.ts`                  |   22 | `@typescript-eslint/no-explicit-any` |
| `src/backend/fns/admin-control.server.ts`                  |   32 | `@typescript-eslint/no-explicit-any` |
| `src/backend/fns/admin-control.server.ts`                  |  520 | `@typescript-eslint/no-explicit-any` |
| `src/backend/fns/admin-control.server.ts`                  |  520 | `@typescript-eslint/no-explicit-any` |
| `src/backend/fns/chart-review.server.ts`                   |   35 | `@typescript-eslint/no-explicit-any` |
| `src/backend/fns/chart-review.server.ts`                   |   63 | `@typescript-eslint/no-explicit-any` |
| `src/backend/fns/chart-review.server.ts`                   |   69 | `@typescript-eslint/no-explicit-any` |
| `src/backend/fns/chart-review.server.ts`                   |   73 | `@typescript-eslint/no-explicit-any` |
| `src/backend/fns/chart-review.server.ts`                   |  123 | `@typescript-eslint/no-explicit-any` |
| `src/backend/fns/chart-review.server.ts`                   |  139 | `@typescript-eslint/no-explicit-any` |
| `src/backend/fns/chart-review.server.ts`                   |  143 | `@typescript-eslint/no-explicit-any` |
| `src/backend/fns/chart-review.server.ts`                   |  147 | `@typescript-eslint/no-explicit-any` |
| `src/backend/fns/chart-review.server.ts`                   |  214 | `@typescript-eslint/no-explicit-any` |
| `src/backend/fns/chart-review.server.ts`                   |  251 | `@typescript-eslint/no-explicit-any` |
| `src/backend/fns/chart-review.server.ts`                   |  253 | `@typescript-eslint/no-explicit-any` |
| `src/backend/fns/chart-review.server.ts`                   |  286 | `@typescript-eslint/no-explicit-any` |
| `src/backend/fns/chart-review.server.ts`                   |  287 | `@typescript-eslint/no-explicit-any` |
| `src/backend/fns/chart-review.server.ts`                   |  438 | `@typescript-eslint/no-explicit-any` |
| `src/backend/fns/manage-users.server.ts`                   |   51 | `@typescript-eslint/no-explicit-any` |
| `src/backend/fns/run-audit.server.ts`                      |   35 | `@typescript-eslint/no-explicit-any` |
| `src/backend/fns/run-audit.server.ts`                      |   40 | `@typescript-eslint/no-explicit-any` |
| `src/backend/fns/run-audit.server.ts`                      |  193 | `@typescript-eslint/no-explicit-any` |
| `src/backend/fns/run-audit.server.ts`                      |  208 | `@typescript-eslint/no-explicit-any` |
| `src/backend/fns/run-audit.server.ts`                      |  218 | `@typescript-eslint/no-explicit-any` |
| `src/backend/fns/run-audit.server.ts`                      |  228 | `@typescript-eslint/no-explicit-any` |
| `src/backend/fns/run-audit.server.ts`                      |  293 | `@typescript-eslint/no-explicit-any` |
| `src/backend/fns/run-audit.server.ts`                      |  314 | `@typescript-eslint/no-explicit-any` |
| `src/backend/fns/run-audit.server.ts`                      |  315 | `@typescript-eslint/no-explicit-any` |
| `src/backend/fns/run-audit.server.ts`                      |  315 | `@typescript-eslint/no-explicit-any` |
| `src/backend/fns/tier2.server.ts`                          |  109 | `@typescript-eslint/no-explicit-any` |
| `src/backend/fns/tier2.server.ts`                          |  113 | `@typescript-eslint/no-explicit-any` |
| `src/backend/fns/tier2.server.ts`                          |  113 | `@typescript-eslint/no-explicit-any` |
| `src/backend/fns/tier2.server.ts`                          |  125 | `@typescript-eslint/no-explicit-any` |
| `src/backend/fns/tier2.server.ts`                          |  161 | `@typescript-eslint/no-explicit-any` |
| `src/backend/fns/tier2.server.ts`                          |  309 | `@typescript-eslint/no-explicit-any` |
| `src/components/admin/ControlCenter.tsx`                   |   51 | `@typescript-eslint/no-explicit-any` |
| `src/components/quality/DataQuality.tsx`                   |   30 | `@typescript-eslint/no-explicit-any` |
| `src/pages/admin/OrgDetail.tsx`                            |   41 | `@typescript-eslint/no-explicit-any` |
| `src/pages/admin/QaReview.tsx`                             |   31 | `@typescript-eslint/no-explicit-any` |
| `src/pages/admin/QaReview.tsx`                             |   62 | `@typescript-eslint/no-explicit-any` |
| `src/pages/admin/QaReview.tsx`                             |  271 | `@typescript-eslint/no-explicit-any` |
| `src/routes/api/assistant.ts`                              |   42 | `@typescript-eslint/no-explicit-any` |
| `src/routes/api/assistant.ts`                              |   45 | `@typescript-eslint/no-explicit-any` |
| `src/routes/api/assistant.ts`                              |   46 | `@typescript-eslint/no-explicit-any` |
| `src/routes/api/signup-check.ts`                           |   54 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/chart-review/index.ts`          |   37 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/chart-review/index.ts`          |   65 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/chart-review/index.ts`          |   71 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/chart-review/index.ts`          |   75 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/chart-review/index.ts`          |  125 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/chart-review/index.ts`          |  141 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/chart-review/index.ts`          |  145 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/chart-review/index.ts`          |  149 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/chart-review/index.ts`          |  213 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/chart-review/index.ts`          |  250 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/chart-review/index.ts`          |  252 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/chart-review/index.ts`          |  285 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/chart-review/index.ts`          |  286 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/chart-review/index.ts`          |  368 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/manage-users/index.ts`          |   45 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/run-audit/index.ts`             |   28 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/run-audit/index.ts`             |   33 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/run-audit/index.ts`             |  132 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/run-audit/index.ts`             |  138 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/run-audit/index.ts`             |  153 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/run-audit/index.ts`             |  256 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/run-audit/index.ts`             |  271 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/run-audit/index.ts`             |  281 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/run-audit/index.ts`             |  291 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/run-audit/index.ts`             |  352 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/run-audit/index.ts`             |  373 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/run-audit/index.ts`             |  374 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/run-audit/index.ts`             |  374 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/run-audit/publish_lock_test.ts` |   11 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/run-audit/publish_lock_test.ts` |   21 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/run-audit/publish_lock_test.ts` |   41 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/run-audit/publish_lock_test.ts` |   45 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/run-audit/publish_lock_test.ts` |   45 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/run-audit/publish_lock_test.ts` |   47 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/tier2/index.ts`                 |  117 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/tier2/index.ts`                 |  121 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/tier2/index.ts`                 |  121 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/tier2/index.ts`                 |  132 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/tier2/index.ts`                 |  168 | `@typescript-eslint/no-explicit-any` |
| `supabase-source/functions/tier2/index.ts`                 |  267 | `@typescript-eslint/no-explicit-any` |
| `tests/ai-regression-score.test.ts`                        |   53 | `@typescript-eslint/no-explicit-any` |
| `tests/baa-email-delivery.test.ts`                         |   36 | `@typescript-eslint/no-explicit-any` |
| `tests/engine_golden.test.ts`                              |   38 | `@typescript-eslint/no-explicit-any` |
| `tests/engine_golden.test.ts`                              |   39 | `@typescript-eslint/no-explicit-any` |
| `tests/engine_golden.test.ts`                              |  125 | `@typescript-eslint/no-explicit-any` |
| `tests/engine_golden.test.ts`                              |  133 | `@typescript-eslint/no-explicit-any` |
| `tests/engine_golden.test.ts`                              |  139 | `@typescript-eslint/no-explicit-any` |
| `tests/mfa-staff-removal-guard.test.ts`                    |    6 | `@typescript-eslint/no-explicit-any` |
| `tests/mfa-staff-removal-guard.test.ts`                    |    9 | `@typescript-eslint/no-explicit-any` |
| `tests/parsers.test.ts`                                    |   19 | `@typescript-eslint/no-explicit-any` |
| `tests/parsers.test.ts`                                    |   37 | `@typescript-eslint/no-explicit-any` |
| `tests/parsers.test.ts`                                    |   39 | `@typescript-eslint/no-explicit-any` |
| `tests/parsers.test.ts`                                    |   47 | `@typescript-eslint/no-explicit-any` |
| `tests/parsers.test.ts`                                    |   61 | `@typescript-eslint/no-explicit-any` |
| `tests/tier2-ai-preflight.test.ts`                         |    5 | `@typescript-eslint/no-explicit-any` |
| `tests/tier2-ai-preflight.test.ts`                         |   30 | `@typescript-eslint/no-explicit-any` |
| `tests/tier2-review-queue.test.ts`                         |    5 | `@typescript-eslint/no-explicit-any` |
| `tests/tier2-review-queue.test.ts`                         |   23 | `@typescript-eslint/no-explicit-any` |
| `tests/tier2-review-queue.test.ts`                         |   34 | `@typescript-eslint/no-explicit-any` |
| `tests/tier2-review-queue.test.ts`                         |   98 | `@typescript-eslint/no-explicit-any` |
| `tests/tier2-review-queue.test.ts`                         |   98 | `@typescript-eslint/no-explicit-any` |
| `tools/ai_regression.ts`                                   |   75 | `@typescript-eslint/no-explicit-any` |
| `tools/ai_regression.ts`                                   |   88 | `@typescript-eslint/no-explicit-any` |
| `tools/ai_regression.ts`                                   |  112 | `@typescript-eslint/no-explicit-any` |
| `tools/ai_regression.ts`                                   |  113 | `@typescript-eslint/no-explicit-any` |
| `tools/ai_regression.ts`                                   |  128 | `@typescript-eslint/no-explicit-any` |
| `tools/ci_golden_engine.ts`                                |   24 | `@typescript-eslint/no-explicit-any` |
| `tools/ci_golden_engine.ts`                                |  123 | `@typescript-eslint/no-explicit-any` |
| `tools/golden-compare.ts`                                  |    3 | `@typescript-eslint/no-explicit-any` |
| `tools/golden-compare.ts`                                  |    4 | `@typescript-eslint/no-explicit-any` |
| `tools/golden-compare.ts`                                  |   22 | `@typescript-eslint/no-explicit-any` |
| `tools/golden-compare.ts`                                  |   37 | `@typescript-eslint/no-explicit-any` |
| `tools/golden-compare.ts`                                  |   41 | `@typescript-eslint/no-explicit-any` |
| `tools/golden-compare.ts`                                  |   44 | `@typescript-eslint/no-explicit-any` |
| `tools/golden-compare.ts`                                  |   54 | `@typescript-eslint/no-explicit-any` |
| `tools/tier2_model_compare.ts`                             |   29 | `@typescript-eslint/no-explicit-any` |
| `tools/tier2_model_compare.ts`                             |   41 | `@typescript-eslint/no-explicit-any` |
| `tools/tier2_model_compare.ts`                             |   64 | `@typescript-eslint/no-explicit-any` |
| `tools/tier2_model_compare.ts`                             |   65 | `@typescript-eslint/no-explicit-any` |
| `tools/tier2_model_compare.ts`                             |   82 | `@typescript-eslint/no-explicit-any` |

## Lower-risk correctness/maintenance (16)

| File                                                   | Line | Rule                      |
| ------------------------------------------------------ | ---: | ------------------------- |
| `src/backend/fns/parse-file.server.ts`                 |  101 | `no-irregular-whitespace` |
| `src/backend/fns/parse-file.server.ts`                 |  110 | `no-irregular-whitespace` |
| `src/backend/fns/parse-file.server.ts`                 | 1719 | `no-useless-escape`       |
| `src/backend/fns/refresh-reference.server.ts`          |   76 | `no-irregular-whitespace` |
| `src/backend/fns/refresh-reference.server.ts`          |  293 | `no-irregular-whitespace` |
| `src/backend/fns/tier2.server.ts`                      |   58 | `no-irregular-whitespace` |
| `src/components/support/SupportDesk.tsx`               |   42 | `prefer-const`            |
| `src/lib/api.ts`                                       |  152 | `no-useless-escape`       |
| `src/lib/phi-hint.ts`                                  |    8 | `no-useless-escape`       |
| `src/lib/upload-archive.ts`                            |   90 | `no-useless-escape`       |
| `supabase-source/functions/parse-file/index.ts`        |   89 | `no-irregular-whitespace` |
| `supabase-source/functions/parse-file/index.ts`        |   98 | `no-irregular-whitespace` |
| `supabase-source/functions/parse-file/index.ts`        | 1397 | `no-useless-escape`       |
| `supabase-source/functions/refresh-reference/index.ts` |   68 | `no-irregular-whitespace` |
| `supabase-source/functions/refresh-reference/index.ts` |  333 | `no-irregular-whitespace` |
| `supabase-source/functions/tier2/index.ts`             |   72 | `no-irregular-whitespace` |
