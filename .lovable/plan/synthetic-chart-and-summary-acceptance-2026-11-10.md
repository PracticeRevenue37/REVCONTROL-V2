# Synthetic chart and summary acceptance

## Verified now

- One direct Anthropic call containing only `Reply OK.` passed: **HTTP 200** on `claude-sonnet-5-5`. No chart/patient data was sent.
- All **20** original synthetic PDFs match their hashes in `docs/tier2_expected.json`.
- Real uploads remain OFF. No activation or publication.
- `summary_prompt_tests` **does not exist** in the connected database. Recording a summary test is blocked until the separately reviewed SQL is applied; do not create it silently or report a recorded result.

## After approval

1. Read exact chart-review v1/v2 and summary v2 prompt snapshots, with model and prompt hashes. Use the same chart text for both models. Keep answer-key labels out of model input.
2. Add the smallest offline 20-note runner reusing the existing PDF/de-identification and strict tool-output validation. Call the direct Anthropic account only. No temperature; forced tool for Sonnet4.5, strict auto tool for Sonnet5.5. Sequential calls, one schema repair, durable per-case checkpoints and safe error codes. No audit/report writes or AI gateway chart processing.
3. Compare all20 cases/model against the supplied manifest; show E/M and procedure agreement with explicit numerator/denominator and **90% / 95%** thresholds. Also retain invalid-output counts, usage/cost when prices are verified, and latency. Unsupported-modifier25 detection is a separate result from missing-modifier25 detection. Do not reuse the unrelated204-case scores as this20-note acceptance.
4. Run a summary-v2 test using only synthetic numeric report input through the existing summary schema boundary; verify output does not invent figures. Save local evidence. Recording in `summary_prompt_tests` remains blocked until its approved schema and trusted recording/authentication path exist; no fabricated passing row or bypass of admin safeguards.
5. Recommend an inactive chart candidate only from complete measured results. A connectivity pass is not quality certification. Prefer v2 only if its verified prompt/model and quality meet the thresholds. Activate nothing. Target supported-model readiness by **20 November2026**.

## Scope and tests

- Pages: none. Existing engines,13checks, dollar math, RLS and switches: unchanged.
- Database migrations: **none in this plan**. Held summary-test SQL needs its own full SQL/rollback approval.
- Files: minimal runner/metrics regression tests plus a dated results report, roadmap and project record. Keep private credentials out of reports.
- Tests: fixture/hash verification, exact20-case denominators, threshold negative controls, invalid-output handling and checkpoint resume; run existing safe local suites.
- Failure policy: report a failed provider/fixture check; do not manufacture scores. No promotion, publication or synthetic data written into live tables.

## Rollback and blockers

Rollback is removing only this task's runner/tests/report edits; no database rollback is needed. Provider calls already made cannot be undone and incur token charges. Summary result persistence waits on missing schema and a trusted recording path. Complete chart recommendation waits on both20-case runs; older partial/204-case evidence is not substituted.