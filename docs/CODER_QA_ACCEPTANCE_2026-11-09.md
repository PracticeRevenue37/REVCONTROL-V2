# Coder QA completion — prerequisite evidence

## Implemented without database changes
- `src/lib/qa-evidence.ts`: pure exact-text mapper from validated deidentified UTF-16 spans to original-note offsets. Requires text unique in both notes, rejects changed/redacted/missing text, and never reuses AI offsets across redaction. This helper is **not yet connected to chart generation or storage**.
- `src/pages/admin/QaReview.tsx`: suppress repeated keyboard shortcuts; Edit form submission now supports the existing save operation, matching Reject. Existing controls, validations, amounts, publication flow and all styling retained.
- `tests/qa-evidence.test.ts`: six synthetic mapping cases including variable-length redaction, ambiguous repeats, mismatches, emoji and CRLF.
- `tests/qa-quality.test.ts`: concrete 89.999% E/M and 94.999% procedure rejection cases, without rounding.

## Local results
| Suite | Passed | Skipped | Failed |
|---|---:|---:|---:|
| Vitest | 613 | 4 | 0 |
| Bun parser/client-boundary | 6 | 0 | 0 |
| Python pure staging guards | 6 | 0 | 0 |
| Node bridge safety | 6 | 0 | 0 |
| Total executed | **631** | **4** | **0** |

The separately excluded database `tests/engine_golden.test.ts` remains NOT RUN; its five cases are not part of these counts. No database acceptance is claimed. Latest observed preview build: OK.

## Failed / unverified acceptance
- Synthetic intercepted Playwright QA attempt did not load the page: blank viewport, timeout waiting for the first finding. No A/E/R/N acceptance, responsive/theme acceptance or authentic session acceptance is claimed. Stop further feature work at this failure; retained screenshot/script under `/tmp/browser/coder-qa` are temporary debugging evidence only.
- Existing promotion SQL guards are source evidence only. Disposable SQL bypass/isolation/golden tests NOT RUN.
- No actual Anthropic request, signed-in coder journey, AI span generation, evidence persistence or trusted regression certification performed.

## Remaining database design / approval
No migration has been authored or applied. Prepare full proposed SQL and touched objects before asking for fresh backup and separate database go:
- Reuse `ai_reviews`, `findings` evidence, `prompt_versions`, `prompt_regressions`, `qa_reviews`, `qa_review_sessions`.
- Persist exact verified evidence outside locked `create_chart_findings` scoring/math and bind it to the reviewed note and AI-review identity. Mapping must not expose original identifiers to Anthropic or logs.
- Trusted queued regression needs actual execution-model identity as well as candidate/fixture/scorer hashes. Current stored-model fingerprint is insufficient when shared execution model differs. No certification or promotion should be claimed before this is resolved.
- New job/lease storage only if required by the existing queue; explicit grants, deny-by-default policies and isolation tests for new objects. Preserve existing RLS.
- New switches/plan guards remain pending this approval; none inserted or enabled.

## Inventory and boundaries
Changed/created: `src/lib/qa-evidence.ts`, `src/pages/admin/QaReview.tsx`, `tests/qa-evidence.test.ts`, `tests/qa-quality.test.ts`, this acceptance document, `docs/PROJECT_RECORD.md`, `AGENTS.md`, `roadmap.md` and archived approved plan.

No engine SQL, 13 checks, audit math, golden fixture, existing RLS, theme, global CSS, shared UI components, colors, fonts, spacing or layouts changed. No new secrets required for this prerequisite work. No database writes, prompt activation, switch activation or publishing.