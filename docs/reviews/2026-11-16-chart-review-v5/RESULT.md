# Chart review v5 certification — 17 Nov 2026 (preview only, v4 stays active)

Synthetic set `docs/tier2_regression_set_v2.json` with answer key `tier2_regression_set_v2_1.json`; Claude Sonnet 5.5; 204 cases / 133 procedure lines. v5 resumed from the 150-case checkpoint; fresh v4 baseline on the same 204 cases (`v4-baseline.json`). Detail in `comparison.json`.

| | v4 (fresh) | v5 | Gate |
|---|---|---|---|
| E/M | 203/204 (99.5%) | 204/204 (100%) | >=90% PASS |
| Procedures | 129/133 (97.0%) | 129/133 (97.0%) | >=95% PASS |
| Flags per note | 4.50 | 0.45 | — |
| Nothing v4 got right turns wrong | | 1 regression: CLM500429 procedure 2 | FAIL |

Cases where v5 differs from v4: CLM500261 (17003 units 1->0, v5 now correct), CLM500359 (E/M v5 correct, v4 wrong), CLM500378 (second line not supported -> 17003x1, same score), CLM500429 (17003 units 0->1, v5 wrong: regression).

Resume note: the checkpoint's request-format fingerprint covered src/lib/ai-output.ts before the 16 Nov summary fix, whose only change is the report-summary token limit (900->2000), not used by chart requests. The resume used a temporary copy of the runner that fingerprinted the checkpoint-era file; the runner itself is unchanged.
