# Tier 2 continuation — 10 November 2026

## Outcome
No publication, prompt activation, report release, switch change or SQL application.
Real uploads verified OFF. Deadline remains 20 November.

V1 was already complete in the durable sealed `TIER2_V1_V2_PROGRESS_2026-11-10.json`: reused without repeating 204 paid calls. V4 is **not created or tested**: the authorized Admin creation action intentionally refuses until the previously proposed admin/step-up guard is approved and installed. The current live creation function lacks fresh step-up enforcement. No direct insert, impersonation or bypass was used. The signed-out preview cannot provide the user's fresh authenticator proof. Existing inactive v2's 25 cases have not been relabelled as v4.

## Models and metrics
| Version | Model | Coverage | Known token estimate | p95 |
|---|---|---|---|---|
| Chart v1 | claude-sonnet-4-5 | 204/204, 0 failed outputs, 1 repair | $4.285179 | 23.29 seconds |
| Chart v4 | requested claude-sonnet-5-5; not saved | 0/204 | Not run | Not available |
| Existing chart v2, separate evidence | claude-sonnet-5-5, inactive | 25/204 | $0.570742 | 15.18 seconds |
| Summary v2 | claude-sonnet-5-5, existing active | Fresh numeric-only synthetic test 1/1 PASS | $0.010023 | One call: 4.976 seconds, not a meaningful p95 |

V1 final precision is **40.63%**, not the earlier interim 48.6%.

| Finding type | TP | FP | FN | Precision | Recall |
|---|---:|---:|---:|---:|---:|
| Overcoded E/M | 52 | 76 | 0 | 40.63% | 100% |
| Undercoded E/M | 20 | 0 | 25 | 100% | 44.44% |
| Unsupported modifier 25 | 68 | 0 | 1 | 100% | 98.55% |

E/M **direction** agreement is 104/204 = **50.98%**, below 90%. This is NOT exact supported-code accuracy. The supplied 204-case answer set has only three finding booleans; no exact supported E/M code or supported procedure code/unit answers, and old saved results have no full procedure reviews. Therefore exact E/M/procedure promotion accuracy cannot be certified from this checkpoint. Do not substitute modifier-25 accuracy for the 95% procedure gate.

Separate original 20-note evidence remains v1 E/M 13/17 (76.47%), v2 17/17 (100%), both procedure codes/units 11/11 (100%). It is not v4 or all-204 certification.

## Ten synthetic false positives
Case numbers below are one-based original fixture positions; expected answers are unchanged.
| Case | Billed E/M | Pattern behind v1's extra overcode flag |
|---|---|---|
| 4 | 99214-25 | Procedure-only biopsy; model flags absent separate E/M as both modifier eligibility and overcoding. |
| 85 | 99214-25 | Planned cryotherapy only; same double classification. |
| 97 | 99213-25 | Planned punch biopsy only; same double classification. |
| 106 | 99214-25 | Cryotherapy only; model additionally suggests a lower E/M level. |
| 115 | 99213-25 | Cryotherapy only; model suggests minimal/no separate E/M. |
| 40 | 99214-25 | Biopsy only; model applies minimal MDM instead of limiting the finding to modifier eligibility. |
| 57 | 99212-25 | Cryotherapy only; model rejects even the low E/M level. |
| 135 | 99212-25 | Biopsy only; absence of separate E/M creates the second flag. |
| 62 | 99204-25 | Cryotherapy only; model challenges both new-patient E/M level and separate-service eligibility. |
| 167 | 99213 | Clean control: model interprets self-limited problems/previous-note review/OTC treatment as insufficient low MDM, while supplied label says no overcode. |

Nine of these ten are modifier-25-only expected positives. Across **all** 76 v1 overcoding false positives, **55** also have expected unsupported modifier 25. Dominant pattern: the model translates “no separately identifiable E/M” into an additional overcode finding, but the supplied answer set assigns that problem to modifier 25 only. The remaining sampled case is genuine MDM interpretation disagreement. These are false positives against the supplied answer set, not proof each clinical rationale is wrong; a certified coder should review category overlap. Do not alter labels to raise scores.

## Runner and interruption costs
Runner retains fixed ordering and sealed hashes; at most30 new cases per invocation. Defaults to570 seconds, reserves250 seconds before starting each case for original+repair calls (120 seconds each). It resumes by skipping saved cases, checkpoints before each provider attempt and after returned usage, and writes a per-chunk cost ledger including repair usage. Interrupted calls have unknown billed cost, never zero; unresolved outcomes and provider denials block automated continuation. Exclusive sandbox lock also serializes the standalone summary test. No scheduled/background process was left running.

The runner code is outside the sealed request-contract file, so existing prompt/fixture/contract identity is not changed. Historical attempts cannot be retroactively reconstructed: the older checkpoint's $4.285179 is only its known token estimate, not a complete invoice across earlier abandoned runs.

## Summary recording / SQL approval
Fresh result saved in `docs/SUMMARY_V2_TEST_2026-11-10.json`: HTTP success, schema and number validation PASS,581 input/552 output tokens. **Not recorded in summary_prompt_tests**, which is absent.
Standalone SQL and non-destructive rollback:
- `docs/SUMMARY_TEST_RECORDING_PROPOSED_2026-11-10.sql`: new admin-readable/service-writable table and fingerprint-validated service-only recording function with audit-chain entry; no prompt activation or held QA changes.
- `docs/SUMMARY_TEST_RECORDING_ROLLBACK_2026-11-10.sql`: revokes access and preserves historical evidence; does not erase audit entries.
- Existing `docs/PROMPT_CREATION_GUARD_PROPOSED_2026-11-10.sql` remains unapplied. It needs separate SQL approval plus exact-current undo before authorized v4 creation can proceed.

## Recommendation
Do **not** newly activate v1 or v4 on this evidence. V1 fails E/M direction and the original 20-note E/M gate. Sonnet5.5 v2 is promising but incomplete; v4 has no results. Finish authorized v4 creation and equivalent scored acceptance before recommending activation. Exact204-code/unit labels require independent coder-approved expected answers; not invented by the model.

## Changes and tests
Changed: `tools/tier2_model_compare.ts`, `tools/AGENTS.md`, new `tools/tier2-chunks.ts`, `tools/summary-v2-test.ts`, `tests/tier2-chunks.test.ts`, additive SQL role-matrix attestation probe, result/SQL documents and project task records.
Tests:20 focused passed; full803 Vitest +6 Bun +6 Python = **815 passed**,9 skipped (4 Vitest,5 disposable database golden). Initial broad Vitest incorrectly included3 Bun-only files; corrected runners pass. Changed-file ESLint0 errors; preview build log OK.
Not run: genuine authorized v4 creation/full204 v4, trusted summary database recording, disposable role SQL matrix, staging/coder acceptance. No UI changes or new routes.