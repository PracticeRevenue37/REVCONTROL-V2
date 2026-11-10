# Batched regression, Summit ledger and retention follow-ups

## Verified now
- Real uploads remain OFF; no switch changed and nothing published.
- Summit archive remains **817 ledger rows + 3 events**. Live ledger remains **817 rows / $46,534.75 Identified**; no reset performed.
- Chart versions: v1 active, v2/v3 inactive, **v4 absent**. v1 and v2/v3 have identical prompt text hashes.
- Retention creation SQL is still unapplied and its saved rollback matches the current function.
- Prompt versions currently makes the model field **read-only**, so the requested v4 cannot yet be created through that screen. Fix that creation-only field; never activate a version.
- One read-only query used an incorrect column name; corrected to `identified_amount`, then returned the totals above. No data affected.

## Approval boundaries
Backup verified 10 Nov is recorded. The retention SQL file is explicitly approved for application; execute that exact complete SQL once after this plan's go, preserve grants and numbered mirror, verify the resulting routine, and never save 90 on the user's behalf or execute a purge.

Summit reset is approved in principle, but house rules require showing its complete guarded SQL/rollback before running it. Ledger identity/upsert needs reviewed SQL, not a guess-merge. Data selection is **plan + unapplied SQL only**. Aliza's QA SQL remains held. No engine SQL/math, existing RLS, theme, promotion or switches change. Continue isolated test/case failures and report them; provider denial/credit/security failures still pause the affected external work safely.

## 1. Durable regression batches and inactive v4
Files: `tools/tier2_model_compare.ts`, focused helper/tests, `tools/AGENTS.md`, `src/pages/admin/Prompts.tsx` creation field only.

- Use a fixed seed, record fixture/prompt/order hashes, and create a reproducible type-mixed order in batches of 25. Preserve all 204 original case identities without editing the fixture. Mixed multilabel strata must account for controls, not just positive findings.
- Save validated atomic progress after every case and batch. Resume only matching fixture, prompt, request contract and seed; never silently mix incompatible prior partial output. Import the prior 85 cases only where attribution/request hashes can be proved; otherwise retain them as separate partial evidence and explain rerun cost.
- Finish all v1 cases before v4. Existing >10% model-failure cutoff remains; single invalid cases are recorded and continued, not treated as valid predictions. Provider denial/rate/billing pauses retain progress. No background job left running after the turn: persist checkpoints and report any unfinished batches.
- Store synthetic model explanation for overcoded false positives without adding PHI. Report TP/FP/TN/FN per type, precision, recall, schema-invalid versus transport failures, usage/cost with verified pricing and p95. Provide up to 10 actual overcoded false positives with the model's reason; never invent missing examples or metrics.
- Keep direct Anthropic processing and shared strict-tool/no-temperature boundary (forced v1; strict auto v4). No AI activation or report changes.
- Allow editing **Claude model** when creating an inactive version. Exact user steps after the change: Admin → Prompt versions → Chart review → New version; preserve v1 text, enter `claude-sonnet-5-5`, Create version; verify next version is v4 and has no Active badge. Never click Activate. Temperature/tool mode are not fields on this page: shared request code omits temperature and chooses strict auto for that model.
- v4 comparison waits for the user's saved inactive v4; do not claim an unsaved offline candidate is a database version.

## 2. Summit reset and ledger identity — show SQL first
Objects: `recovery_ledger`, `recovery_events`, preserved `ledger_archive_20261110`, `recovery_sync_run` and publication caller. No report or audit-input reset.

- Capture full current routine/ACL and ledger dependency/trigger definitions. Show bounded transaction SQL verifying Test org, exact archive/live contents and counts, no active work, and full rollback restoring original IDs/events from the preserved archive.
- Reset only Summit's live ledger/dependent recovery events after all safeguards pass and SQL go. Preserve archive byte-for-byte and old report payload hashes. Do not cascade into claims, denials, appeals, remits or reports. Verify zero live ledger, unchanged 817+3 archive, and other practices unchanged.
- Claim identity: practice + canonical claim + line + finding type. Aggregate identity: practice + finding type + payer + bucket/period. Do not use run ID or title as identity. Resolve NCCI claim-level evidence rather than storing it as a run-specific aggregate.
- Use canonical identity uniqueness and publish-path upsert. Preserve recovered cash, status, baseline/evidence and history; a repeat audit must not erase worked recovery. Validate real payer/bucket/period evidence; missing identity fails closed instead of guessed grouping.
- Do not apply a global merge to existing practices. Existing non-Summit key backfill/collision handling needs a separate reviewed additive proposal; no destructive cross-practice cleanup.
- Automated synthetic SQL test: publish then republish same report → **0 new ledger rows**; subsequent run with same identity updates rather than duplicates; concrete claim/aggregate keys remain distinct; prevention excluded.
- Docker/disposable DB unavailable currently. Do not substitute the shared backend for isolation acceptance. Show this blocker before claiming identity SQL ready to apply.

## 3. Apply approved retention creation SQL
Exact file: `docs/RETENTION_SETTING_CREATE_PROPOSED_2026-11-10.sql`; rollback: `docs/rollback/2026-11-10_retention_setting_create_rollback.sql`.

It checks fresh verification + admin, accepts integer retention days 1–3650, creates the missing key only for retention, retains existing behavior for other settings, and writes the existing hash-chain activity log. It writes no setting by itself and changes no purge clock.

After application and verification, tell Fiza she can use **Admin → Advanced settings → Data retention**, enter **90**, complete verification and save. Verify exact page label before giving those steps. Authorization/invalid-value tests and read-back required; genuine signed-in checks cannot be replaced by synthetic browser interceptions. Report limitations separately.

## 4. Data selection: unapplied SQL only
Continue `docs/SELECTED_INPUT_NARROW_EXCEPTION_PROPOSAL_2026-11-10.md` and approved selected-files plan. Latest-batch checkboxes, atomic Start fresh, admin-only 30-day restore, exact file IDs/period, active-only hashes and unchanged old reports remain the target.

Current public engine reads/canonical overwrites do not enforce selection. Full executable SQL requires typed immutable snapshots, safe source/output identity mapping and complete helper/preparation/report coverage. Do not present a manifest-only migration as a fix. New selected reader copies may differ only in approved input identifiers; existing engines/math/RLS unchanged. SQL stays unapplied; full SQL/rollback readiness is reported honestly if blocked.

## 5. Held QA SQL — reproduce without applying
Paste the **entire unchanged** `docs/QA_FOLLOWUP_PROPOSED.sql` below, with explanation grouped by statement:

1. Transaction boundaries: all changes intended together; still held.
2. `summary_prompt_tests` table/grants/RLS/admin read policy: trusted server evidence, no browser writes.
3. Promotion guard/revoke: immutable versions; current exact fixture and thresholds for chart activation; working-key/zero-failure evidence for summaries. No activation performed.
4. Retirement setting insertion: changes configured dates if applied; these dates/fallback model names require fresh verification, not implied approval.
5. Retirement reader/grants: service-only list of model usage and dates; no browser caller.
6. Job alerts/grants: preserves existing alert branches, adds unknown retirement dates and too-small LEIE list warning.
7. LEIE approval table/grants/RLS: admin-visible, server-written, exact staged/active fingerprints and counts with deadline.
8. Fingerprint helper/grants: hashes source rows rather than logging identities.
9. Admin approval function/grants: admin + fresh verification, completed staged load, dedup counts, locked lists, five-minute approval and hash-chain log.
10. Activation function/grants: complete staging, 90% active-count guard; holds on missing/expired/drifted approval; replaces active list atomically only after checks and retains approval history. Contains actual reference-list deletion/replacement; do not apply under this task.
11. Final audit event: records configuration only if the package applies.

Potential stale fixture/date configuration, new-table collisions and Docker acceptance remain review risks. Held SQL is not bundled into retention application.

## Completion report and tests
Run focused regression ordering/resume/metric tests, prompt save inactive check, retention rule tests and ledger synthetic/idempotency tests where safe; full existing safe suite and formatting/lint/preview checks. Never claim DB/RLS/golden/real-session acceptance from unit tests alone.

Report each applied migration/mirror, changed files, full counts, exact rollback, regression progress/errors/cost, preserved archive/live totals and every blocker. No new secrets, switches, promotion or publication. Long regression execution and user-created v4 may require continuation from saved batches; unfinished work is explicitly named.

## Verbatim held QA SQL