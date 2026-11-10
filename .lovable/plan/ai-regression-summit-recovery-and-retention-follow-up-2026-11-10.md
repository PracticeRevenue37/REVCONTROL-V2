# AI regression, Summit recovery, and retention follow-up

## Scope
Keep audit engines, audit math, published report payloads, themes, and switches unchanged. Do not publish or promote prompts. Hold `docs/QA_FOLLOWUP_PROPOSED.sql` throughout.

## 1. AI requests and comparison
- Diagnose the exact v4 HTTP 400 type/message without exposing keys or chart content. The previous runner stored only HTTP status, so label any fresh diagnostic separately rather than claiming it is the original response.
- Share a forced `tool_use` request and strict chart input schema between chart review and the comparison runner. Remove assistant prefill and unsupported optional parameters. Preserve de-identification, evidence checks, bounded repair, and existing output limits.
- Capture v1 and create v4 with the identical prompt body and requested model, inactive only, through the authorized creation path. Do not bypass authenticator checks.
- Run both against `docs/tier2_regression_set.json` sequentially; record case failures, continue independent cases, and stop a model after its failures exceed 10% of the full 204-case set (21 failures). Include failures in recall and label incomplete results.
- Report per-type precision/recall, exhausted repairs, usage, verified-price cost (otherwise unavailable), and p95. Never substitute a different model if the requested model is unavailable.

## 2. Summit ledger
- List current Summit TEST ledger/event counts and verify the existing archive matches them before any reset.
- Show complete proposed SQL, touched objects, permissions, and exact rollback before application; retain the standing separate SQL-go requirement for newly revised SQL.
- Build only recoverable in-window denials, actual period underpayments, aged A/R, and correctable bundling from verified source rows. Exclude prevention and annualization; do not force the total to a target.
- Resolve aggregate findings to actual claim/line identities before resetting. If unavailable, keep Summit's current ledger intact and report that blocker rather than inventing lines.
- Add the practice + claim + line + finding-type unique identity and upsert in the existing publication sync, preserving payment/status evidence for other practices and future updates.
- Reset/rebuild Summit only after archive/dependency verification; compare line-level totals by category and explain differences from approximately $14,160. Do not republish a report as a test.

## 3. Retention control
- Reuse `admin_set_setting` and the existing Settings → Data retention control; permit creation only of missing `retention.days_after_release` with bounded integer validation.
- Preserve admin authorization, fresh two-step proof, and hash-chained audit logging. Unknown other keys remain refused.
- Capture routine definition/permissions and prepare rollback. Do not set 90 or run purge; Fiza sets the value herself once verified.

## 4. Held QA SQL
- Paste the complete current proposal with a plain explanation per statement, including grants, policies, retirement settings, promotion guard, alert reader, and LEIE approval/activation.
- Clearly distinguish proposal dates from independently verified provider dates. Apply none of it.

## Tests and acceptance
- Synthetic request-contract tests: forced tool, strict schema, no prefill/temperature, wrong encounter/invalid response repair, and 21-of-204 stop boundary.
- Disposable SQL tests: same-report republish adds zero rows; a later run updates the same identity; prevention excluded; other-practice/payment/status preservation; missing-retention-key admin success and unauthorized/without-step-up refusal.
- Run focused tests then the full available safe suite; continue independent tasks after failures and list each blocker. No shared-database test fixtures or permission bypass as a substitute for unavailable Docker.
- Verify retention save/readback through an authentic admin session if available; otherwise report it unverified.
- List every applied migration, byte-identical numbered source mirror, rollback, changed file, and test count. Leave unresolved tasks explicitly blocked.

## Technical touchpoints
`src/lib/ai-output.ts`, `src/backend/fns/chart-review.server.ts`, `tools/tier2_model_compare.ts`, their tests; `prompt_versions`, `recovery_ledger`, `recovery_events`, `recovery_sync_run`, `admin_set_setting`; existing retention page only if required. No new user-facing screens or tables unless a reviewed identity/history requirement proves necessary.