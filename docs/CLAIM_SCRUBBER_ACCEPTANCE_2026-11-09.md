# Pre-submission scrubber — prerequisite acceptance

## Scope

Plan approved Nov 9. Reuse existing draft storage, evaluator, worklist/export and estimated prevention. Real uploads read OFF. No historical audit-engine SQL/math, existing RLS, application behavior, theme, shared UI, switches or publication changed.

## Added

- `docs/claim_scrubber_expected.json`: exact approved synthetic expectations before tests.
- `tools/generate_scrubber_claims.py`: local synthetic-only CSV fixture derived from unchanged generator output; no database/network, no golden edits.
- `tests/claim-scrubber-fixture.test.ts`: actual CSV draft parser preserves planted units/diagnosis/auth errors and clean counterparts; controlled test factors yield existing scoring-oracle 75/0 and expected top three reasons. History and filing boundary assertions added.
- `roadmap.md`: scope and remaining gates.

| Local fixture check                                             | Result                                        |
| --------------------------------------------------------------- | --------------------------------------------- |
| Error claim: 20 units, missing diagnosis, missing required auth | Parser preserved inputs; controlled oracle 75 |
| Top three controlled reasons                                    | AUTH_MISSING, DIAGNOSIS_MISSING, MUE          |
| Clean claim: 1 unit, L57.0, synthetic authorization             | Parser preserved inputs; controlled oracle 0  |
| History 10 denied / 20 matching                                 | Oracle 12.5 points; 19 samples gives 0        |
| Filing ages 74/75/90/100/101 with 100-day policy                | 0/10/20/20/30                                 |
| Golden generator output after fixture derivation                | Unchanged                                     |

The controlled MUE limit of 14 is a **fixture predicate**, not a claimed current payer/CMS rule. These tests do not execute scrub_evaluate, verify readiness, or prove denial prevention. No duplicate production scoring implementation was added.

## Full local suites

| Suite                                        |  Passed | Skipped | Failed |
| -------------------------------------------- | ------: | ------: | -----: |
| Vitest (102 files)                           |     603 |       4 |      0 |
| Bun parsers/client guard/golden declarations |       6 |       5 |      0 |
| Python safety                                |       6 |       0 |      0 |
| Standalone Node bridge                       |       6 |       0 |      0 |
| Total                                        | **621** |   **9** |  **0** |

## Remaining implementation and blockers

- Queue consistency: current scrubber batch processing, correction/recheck and connector paths need durable bounded queue integration, with no inline bypasses.
- Scrubber ICD-10 still reads legacy references; needs service-date catalogue selection without touching engine_icd10. MUE service-date version applicability and NCCI modifier exceptions must not be invented where reference support is absent.
- Evaluator always records effective-dated payer enrollment unavailable. Clean zero-score claims remain Incomplete, not Ready; applicable LCD evidence also unavailable. Preserve this safety until real evidence is supplied, not a silent bypass.
- Reevaluation freshness, stricter eligible 835 provenance/modifier evidence, default-OFF enhancements switch and authenticated evaluator/queue/export/weekly acceptance remain unimplemented.
- No SQL migration proposed as ready or applied. Durable evaluator/queue changes require fresh backup, complete SQL/touched-object review and separate go. Existing role/tenant policies remain locked; new objects require deny-by-default grants/isolation tests.
- TEST_DATABASE_URL, TEST_SUPABASE_URL and STAGING_BASE_URL absent; disposable SQL/golden/isolation and authentic signed-in acceptance NOT RUN. No live/Summit substitute.

No new secrets needed for local tests. Staging requires an isolated target and authentic test sessions plus applicable reference/enrollment evidence. Weekly output remains Estimated denials prevented, not proved payer avoidance or recovered cash. No model training or AI calls.
