# Twenty-note chart and summary acceptance — 10 November 2026

Connection: **PASS HTTP_200**, tiny direct-provider call, no patient data. Original synthetic PDF hashes:20/20. Direct Anthropic only; no gateway, database writes, report publishing or activation. Chart v1/v2 prompts are byte-identical; only model/tool-choice differs.

| Prompt | Model | Cases | E/M (target90%) | Procedures (target95%) | Units | Invalid | Repairs | p95 | Verdict |
|---|---|---:|---|---|---|---:|---:|---|---|
| v1 | claude-sonnet-4-5 | 20/20 | 13/17 (76.47%) | 11/11 (100.00%) | 11/11 | 0 | 0 | 26.17s | FAIL |
| v2 | claude-sonnet-5-5 | 20/20 | 17/17 (100.00%) | 11/11 (100.00%) | 11/11 | 0 | 0 | 15.97s | PASS |

E/M denominator17: three procedure-only notes have no expected E/M code. Procedure denominator11 billed procedure lines; codes and exact supported units checked separately. No failed output was counted as a successful prediction.

## Per-case E/M

| Synthetic case | Expected | v1 supported | v1 result | v2 supported | v2 result |
|---|---|---|---|---|
| 1 | 99205 | 99205 | PASS | 99205 | PASS |
| 2 | 99215 | 99204 | FAIL | 99215 | PASS |
| 3 | 99214 | 99214 | PASS | 99214 | PASS |
| 4 | 99213 | none | FAIL | 99213 | PASS |
| 5 | 99205 | 99205 | PASS | 99205 | PASS |
| 6 | 99214 | 99214 | PASS | 99214 | PASS |
| 7 | 99213 | 99213 | PASS | 99213 | PASS |
| 8 | 99213 | 99213 | PASS | 99213 | PASS |
| 9 | 99204 | 99204 | PASS | 99204 | PASS |
| 10 | 99215 | 99204 | FAIL | 99215 | PASS |
| 11 | 99213 | 99213 | PASS | 99213 | PASS |
| 12 | 99203 | 99203 | PASS | 99203 | PASS |
| 13 | 99213 | 99213 | PASS | 99213 | PASS |
| 14 | 99213 | 99214 | FAIL | 99213 | PASS |
| 15 | 99213 | 99213 | PASS | 99213 | PASS |
| 16 | none | none | PASS | none | PASS |
| 17 | none | none | PASS | none | PASS |
| 18 | 99213 | 99213 | PASS | 99213 | PASS |
| 19 | 99213 | 99213 | PASS | 99213 | PASS |
| 20 | none | none | PASS | none | PASS |

## Usage and cost

- v1: 54793 input / 14955 output tokens.
- v2: 65325 input / 28405 output tokens.
- Cost unavailable: current model prices were not independently verified for this run. Token counts are retained; no cost was invented.

## Summary v2

One synthetic numeric case **PASS** for schema/headline/numeric allowlist after correcting the checker to recognize the supplied90-day A/R bucket boundary. The initial local FAIL and correction are retained in JSON; the same provider output was revalidated, with no second call. Usage581input/550output;5.02s. This is one smoke test, not comprehensive summary certification. Numbers written in words and semantic interpretation are not comprehensively checked by the numeric allowlist.

**NOT recorded in summary_prompt_tests:** table absent in connected database. Held SQL was not applied; no passing row invented. Trusted recording/schema acceptance remains required.

## Recommendation

**Chart-review v2 (inactive Sonnet5.5) is the better candidate on this20-note set**:17/17E/M,11/11procedure codes and units versus v1 E/M13/17. Do not activate yet: the separate204-case candidate run remains incomplete, these20 notes do not prove unsupported-modifier25 specificity, and genuine coder/staging acceptance remains outstanding. Activation requires Fiza approval; supported-model deadline20Nov2026.

## Evidence limits

Original synthetic PDFs were extracted with the installed PDF reader. Fictional identifiers were removed using the existing synthetic filter; signature presence was preserved without its fictional identity. Output used the shared strict schema/one-repair boundary, no temperature, forced v1 tool and strict-auto v2. Full production reference-code/evidence-span processing was not exercised; this is offline model agreement, not live pipeline certification. No new chart data was persisted in the backend.

## Files, tests, rollback

Files: tools/tier2_twenty_compare.ts, tools/tier2-twenty-metrics.ts, tests/tier2-twenty-metrics.test.ts, tools/AGENTS.md, docs/TIER2_TWENTY_RESULTS_2026-11-10.json, this report, roadmap.md, docs/PROJECT_RECORD.md. Root architecture save skipped because its size budget would be exceeded.

Tests:779Vitest passed/4skipped/0failed;6Bun passed/0failed. An initial new-test denominator mistakenly said12procedures; actual fixture11was verified and corrected before calls. New negative control rejects wrong procedure units and invented summary dollars. Changed-file lint clean; preview buildOK. SQL/migrations/secrets/settings/switches/prompt activation/publication:none.

Rollback: remove this task’s offline runner/metrics/tests/docs additions and task records only; no database rollback. Provider token charges cannot be undone. No jobs left running.
