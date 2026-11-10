# Golden coverage and remaining financial SQL — 10 November 2026

Review only. No SQL, application code, switch, audit, AI request or publication changed. Real uploads read OFF. Current review is source inspection plus 58 passing focused unit tests, not database acceptance.

## 1. Golden: corrected counts and every figure

The current comparator already checks **45 current numeric outcomes**, plus **3 dates** and **1 headline/bucket invariant = 49 checks**. The old 30-check implementation had 28 numeric comparisons covering only 27 distinct outcomes (the benchmark was repeated) and two invariants. Its **18 omitted outcomes are already restored**. No retained manifest supports the historical “34/34”; inventing four checks would be misleading.

The file has **51 numeric leaves** including six change-history numbers. History is not six extra current engine expectations: old and new percentages cannot both be today's result. Current `to` values are checked at their outcome paths. The complete older-vs-current mapping is in `docs/reviews/2026-11-09_golden_coverage.md`.

| Every numeric leaf | Expected | Current treatment |
|---|---:|---|
| `totals.claims` | 1429 | Compared; absent/nonfinite observation fails |
| `totals.claim_lines` | 1913 | Compared; absent/nonfinite observation fails |
| `totals.lines_per_provider.Dr Alice Smith` | 953 | Compared; absent/nonfinite observation fails |
| `totals.lines_per_provider.Dr Bob Lee` | 960 | Compared; absent/nonfinite observation fails |
| `denials.Medicare.lines` | 1061 | Compared; absent/nonfinite observation fails |
| `denials.Medicare.denied_lines` | 81 | Compared; absent/nonfinite observation fails |
| `denials.Medicare.denial_rate_lines_pct` | 7.63 | Compared; absent/nonfinite observation fails |
| `denials.Medicare.billed_usd` | 280980.0 | Compared; absent/nonfinite observation fails |
| `denials.Medicare.denied_usd` | 20117.5 | Compared; absent/nonfinite observation fails |
| `denials.Medicare.denial_rate_dollars_pct` | 7.16 | Compared; absent/nonfinite observation fails |
| `denials.Blue Cross.lines` | 852 | Compared; absent/nonfinite observation fails |
| `denials.Blue Cross.denied_lines` | 117 | Compared; absent/nonfinite observation fails |
| `denials.Blue Cross.denial_rate_lines_pct` | 13.73 | Compared; absent/nonfinite observation fails |
| `denials.Blue Cross.billed_usd` | 225675.0 | Compared; absent/nonfinite observation fails |
| `denials.Blue Cross.denied_usd` | 30410.0 | Compared; absent/nonfinite observation fails |
| `denials.Blue Cross.denial_rate_dollars_pct` | 13.48 | Compared; absent/nonfinite observation fails |
| `denials.by_category_lines.eligibility` | 54 | Compared; absent/nonfinite observation fails |
| `denials.by_category_lines.prior_auth` | 35 | Compared; absent/nonfinite observation fails |
| `denials.by_category_lines.bundling` | 61 | Compared; absent/nonfinite observation fails |
| `denials.by_category_lines.medical_necessity` | 21 | Compared; absent/nonfinite observation fails |
| `denials.by_category_lines.missing_info` | 19 | Compared; absent/nonfinite observation fails |
| `denials.by_category_lines.timely_filing` | 2 | Compared; absent/nonfinite observation fails |
| `denials.by_category_lines.duplicate` | 6 | Compared; absent/nonfinite observation fails |
| `em_distribution.Dr Alice Smith.established_em_lines` | 552 | Compared; absent/nonfinite observation fails |
| `em_distribution.Dr Alice Smith.share_99214_99215_pct` | 71.01 | Compared; absent/nonfinite observation fails |
| `em_distribution.Dr Bob Lee.established_em_lines` | 539 | Compared; absent/nonfinite observation fails |
| `em_distribution.Dr Bob Lee.share_99214_99215_pct` | 13.54 | Compared; absent/nonfinite observation fails |
| `em_distribution.benchmark_99214_99215_pct` | 24.84 | Compared; absent/nonfinite observation fails |
| `modifier25_rate.Dr Alice Smith` | 96.62 | Compared; absent/nonfinite observation fails |
| `modifier25_rate.Dr Bob Lee` | 61.86 | Compared; absent/nonfinite observation fails |
| `ar.total_ar_usd` | 66000 | Compared; absent/nonfinite observation fails |
| `ar.days_in_ar` | 45.7 | Compared; absent/nonfinite observation fails |
| `ar.ar_over_90_pct` | 21.21 | Compared; absent/nonfinite observation fails |
| `ar.ar_over_120_usd` | 9000 | Compared; absent/nonfinite observation fails |
| `ar.net_collection_rate_pct` | 78.94 | Compared; absent/nonfinite observation fails |
| `hygiene.duplicate_lines` | 6 | Compared; absent/nonfinite observation fails |
| `hygiene.missing_dx_lines` | 10 | Compared; absent/nonfinite observation fails |
| `hygiene.unspecified_dx_share_pct.Dr Alice Smith` | 18.15 | Compared; absent/nonfinite observation fails |
| `hygiene.unspecified_dx_share_pct.Dr Bob Lee` | 37.89 | Compared; absent/nonfinite observation fails |
| `hygiene.median_charge_lag_days.Dr Alice Smith` | 2 | Compared; absent/nonfinite observation fails |
| `hygiene.median_charge_lag_days.Dr Bob Lee` | 8 | Compared; absent/nonfinite observation fails |
| `hygiene.derm_two_primary_biopsies_claims` | 8 | Compared; absent/nonfinite observation fails |
| `hygiene.derm_17004_with_17000_claims` | 5 | Compared; absent/nonfinite observation fails |
| `underpayment.underpaid_lines` | 130 | Compared; absent/nonfinite observation fails |
| `underpayment.variance_usd` | 861.02 | Compared; absent/nonfinite observation fails |
| `change_notes[0].from.Dr Alice Smith` | 0.0 | Historical old value; not a current engine expectation |
| `change_notes[0].from.Dr Bob Lee` | 21.04 | Historical old value; not a current engine expectation |
| `change_notes[0].to.Dr Alice Smith` | 18.15 | Compared at the corresponding current outcome path; provenance consistency check proposed |
| `change_notes[0].to.Dr Bob Lee` | 37.89 | Compared at the corresponding current outcome path; provenance consistency check proposed |
| `change_notes[1].from` | 40.0 | Historical old value; not a current engine expectation |
| `change_notes[1].to` | 24.84 | Compared at the corresponding current outcome path; provenance consistency check proposed |

### Remaining scope, identifier and metadata gaps

| Fixture field | Value | Current gap / proposed check |
|---|---|---|
| `as_of` | 2026-09-15 | Already compared; runner refuses before database writes unless isolated PostgreSQL current_date equals this date. Clock provisioning still unverified. |
| `period` | 2025-10-01 to 2026-09-15 | Both endpoints already compared. |
| `underpayment.payer` | Blue Cross | Not independently checked: add observed source-line payer check. |
| `underpayment.cpts` | 99214, 11102 | Code identifiers, not numeric amounts: add observed selected-line code membership and eligible-population checks, not invented counts. |
| `underpayment.from_dos` | 2026-03-01 | Add observed selected-line service-date boundary check. Aggregate dollars alone cannot prove this scope. |
| `planted_claim_ids.derm_two_primary_biopsies` | CLM501401–CLM501408 | Count 8 checked; exact finding membership not checked yet. |
| `planted_claim_ids.derm_17004_with_17000` | CLM501409–CLM501413 | Count 5 checked; exact membership missing. |
| `planted_claim_ids.missing_dx` | CLM501414–CLM501423 | Count 10 checked; exact membership missing. |
| `planted_claim_ids.duplicates` | CLM501424–CLM501429 | Count 6 checked; exact cross-claim membership missing. |
| `em_distribution.benchmark_source` | CMS 2024 dermatology established 99214+99215 | Benchmark 24.84 checked; source/denominator require independent reference evidence. Do not test display copy. |
| `hygiene.unspecified_dx_definition` | Description contains unspecified; denominator lines with diagnosis; B07.9/L30.9/L98.9 examples | Percentages checked; independent reference/denominator checks proposed, not copy assertions. |
| `exclusion_planted` | Fictional Carol Zztest, name-only possible match | Isolated seeded-list case only; NOT APPLICABLE on live official lists. Never certify fictional official-list membership. |
| `change_notes` dates/approvals | Three approvals dated 2026-11-04 by Fiza | Approval history, not audit service dates; validate `to` matches current fixture path without asserting obsolete `from` against current engines. |

Restore the old recoverable-denials bounds invariant too; it is an ancillary safeguard, not a missing fixture number. Headline $22,403.40 / $22,357.90 are not expectations in this JSON and must not be silently added.

**Comparator-only proposal awaiting go:** change `tools/golden-compare.ts`, `tools/ci_golden_engine.ts`, and `tests/ci-golden-compare.test.ts`; preserve golden JSON, all engine SQL/math and deadline data. Collect source/finding observations only from the isolated synthetic database, fail on missing evidence, add mutation tests per scope/membership rule and a coverage guard for future numeric fields (including arrays). Do not merely echo the fixture as observations. No tables, pages or migrations. Exact final check count comes from the new manifest; no invented target of 34.

## 2. ONE remaining financial SQL register, in apply order

This supersedes the financial ordering in the Nov9 pending register; its QA alerts/promotion/retirement/LEIE package remains separately **HELD**, not included here. None of the following remaining packages is ready to apply. Preserve existing RLS except separately approved policy changes; new tables need explicit grants, deny-by-default RLS and isolation-matrix coverage. Capture exact current definitions/ACLs/constraints/rows, rehearse complete rollback in disposable CI, show final SQL and wait for SQL go.

| Order | Remaining SQL package | Rollback | Risk | Post-apply checks |
|---|---|---|---|---|
| 1 | **Financial deletion stop + RESTRICT**, one safety package: protective replacements of `delete_file`, `replace_uploaded_files`, `purge_org_phi`, `retention_redact_reports`; direct file/financial hard-delete guards; RESTRICT for appeals→denials, ledger→appeals/claim_lines, recovery_events→ledger, appeal_status_events→appeals. Inventory and protect organization/run/claim/file deletion paths too. Proposal `docs/FINANCIAL_PRESERVATION_PROPOSED.sql` is incomplete, not a ready migration. | Exact routine/ACL snapshot `docs/rollback/2026-11-09_financial_routines_rollback.sql` exists; full constraint/trigger rollback still missing. Keep deletion held after rollback—restoring destructive routines is not a safe operational rollback. | Locks/constraint validation; old callers and organization cleanup may receive protective errors. Explicit DELETEs and SET NULL links also need coverage, not just CASCADE. | Direct RPC/table/parent/organization deletion denied; storage, payments, events, financial counts and report payload hashes unchanged; authorized roles and foreign-practice isolation tested. |
| 2 | **Complete practice soft-delete + audit exclusion + safe re-upload**: files actor/time/reason, descendants, shared-source provenance, archival RPC, active-hash arbitration across direct/ZIP/connector paths; superseded source-removal marker without changing stored report dollars. Must exclude contributions from future audits without modifying locked engine SQL; no complete compatible design exists yet. | Retain bytes, metadata, provenance and append-only audit history; restore caller/routine versions behind OFF flag; exact transaction manifest restores active eligibility and report markers. No complete rehearsed rollback yet. | Metadata-only hiding falsely promises exclusion. Shared inputs, aggregate data, running audits and concurrent re-upload require fail-closed handling. Proposed archive auth also needs admin-without-membership review. | Own-practice owner/admin authorization + step-up; member policy explicit; foreign practice denied; exact filename/reason; ZIP descendants; inactive hash can be re-uploaded; active hash rejected; wrong-file-only inputs excluded, shared-source inputs retained; finished report totals unchanged. Do not enable if any check fails. |
| 3 | **Canonical ledger identity/history/payment evidence**, then **separate approved duplicate merge**: organization + stable claim + stable line + finding type, not run; aliases/observations preserve old rows and payment/status history; update canonical assessment on future runs and republishes. Every sync/list/stats/PDF/CSV/admin consumer must count canonical entries once. Design `docs/CANONICAL_RECOVERY_PLAN_2026-11-10.md`; candidate inventory `docs/RECOVERY_IDENTITY_REVIEW.sql`; full migration/merge not ready. | Exact old routines/ACLs, before-row/event/reference manifest; reverse canonical aliases and reference mappings transactionally, retain every payment/status/event and audit log. Summit-only archive `ledger_archive_20261110` already contains 817 ledger + 3 events; it is not a complete all-practice rollback. | 18 Summit rows lack line identity; missing denial/remit sources and overwritten payment snapshots prevent lossless inference. Do not merge by same title/amount or invent a claim for aged A/R. | Before/after/report reconciliation per practice and category; every payment/event survives; cumulative/partial/reversal/replay cash counted once; two identical runs and republish add zero identities; distinct practices/lines/types stay distinct; report hashes unchanged. Unproven merge groups blocked. |
| 4 | **Missing retention-setting creation**, admin-only `admin_set_setting` upsert for `retention.days_after_release`, fresh step-up and hash-chain audit. Full proposal `docs/RETENTION_SETTING_CREATE_PROPOSED_2026-11-10.sql`. Apply only after safety package and worker compatibility; value-setting remains a separate user action. | `docs/rollback/2026-11-10_retention_setting_create_rollback.sql` restores routine; capture exact prior setting presence/value before any user setting write and restore it separately, without deleting audit history. | Setting 90 could shorten eligibility used by old destructive maintenance. Preview entry field does not prove the database accepts a missing key. | Missing key creation succeeds only for verified admin; members/owners/non-step-up denied; concrete integer validation; audit entry; existing setting updates still work; other settings behavior unchanged. No purge. |
| 5 | **Remaining 90-day lifecycle alignment / dry-run inventory only**: audit all selectors, worker defaults, raw notes/attachments/ZIPs, client/internal/TEST exclusions and active-work holds; authoritative value 90 after separately approved user setting. Update stale SELECT-only dry-run SQL to actual greatest-clock predicates. No purge invocation, storage deletion or purge-enabling SQL. | Restore exact selector/config/worker versions and prior setting; leave purge held. Already-applied selector rollback `docs/rollback/2026-11-10_retention_greatest_rollback.sql`; no need to replay the migration. | “90 everywhere” must distinguish elapsed days from unrelated A/R buckets; non-client policy scope and recent upload/active work must not be widened silently. Storage deletion cannot be rolled back by SQL. | Fresh old/new due-practice, file/note/attachment/storage and hold counts; verify greatest(last release,last upload), threshold boundaries and exclusions; financial preservation counts; zero mutation/storage calls; report counts only, no PHI. |

### Already applied — do not apply again

- Greatest-clock `retention_due()` / `scrub_due_files()` with 90-day fallback and service-only execute: `drizzle/migrations/0133_retention_greatest_clock.sql`, mirror `supabase-source/migrations/0134_retention_greatest_clock.sql`. Last verified post-apply dry run: **0** (10 Nov 10:47:40 UTC), preceded by old/new **0/0**. Canonical setting was absent at last verified read. No fresh retention count is claimed here.
- Report correction withdrawal/reason/access: drizzle0134 / mirror0135; 18 payload hashes unchanged at application.
- Summit reversible archive: drizzle0135 / mirror0136; source ledger not reset/merged.
- The retention fragment in `FINANCIAL_PRESERVATION_PROPOSED.sql` is **obsolete**; never replay it over the already-applied greatest-clock definition.

### Ledger required before/after display

| Scope | Identified before | Identified after | Latest immutable report headline |
|---|---:|---|---:|
| Summit TEST, last verified 10 Nov baseline | $46,534.75 / 817 rows | **Undetermined—no merge/reset applied** | $22,357.90 (6 Nov 16:21:47 UTC) |

Show category-level canonical period estimate beside corresponding report components, duplicate exclusions and unresolved amounts, plus separately reconciled payment/event counts. Headline includes prevention and annualized categories: equality to the entire headline is **not** a valid recovery acceptance rule. No guessed “after” value. Fiza separately approved a Summit-only reset/rebuild alternative; it remains blocked on constituent identity/source evidence, and does not authorize lossless-merge shortcuts for other practices. If that alternative is selected, exact category manifest and rollback must be reviewed before deletion. No other practice reset is proposed.

### CASCADE inventory already reviewed (reverify before final SQL)

Denials→appeals; appeals→appeal_status_events; organizations→appeals/appeal_status_events/recovery_ledger/recovery_events; recovery_ledger→recovery_events; audit_runs→findings/reports/contract_line_calculations; findings→qa_reviews; claims→claim_lines; files→child files/CPT frequency/scrub batches. There is no direct recovery→denial FK and no direct CASCADE into denials/remits in that captured schema. Explicit file/purge DELETEs and payment-column clearing are the additional financial hazards. Exact constraint list: `docs/FINANCIAL_SAFEGUARDS_PLAN_2026-11-09.md`. A fresh read-only inventory attempted this turn failed because the archive query referenced a nonexistent column; it changed nothing. This inventory and ledger baseline are clearly dated, not claimed fresh.

## 3. Wrong-file practice experience now

**It does not yet meet your requested behavior.** Preview source shows Remove file for owner/admin, not ordinary practice members. With archival OFF, clicking it reports: “File removal is paused to protect payments and appeal history. Contact support.” The file remains visible and its parsed inputs remain available. Replace also refuses with a protective message.

The correct proposed behavior is **Archive wrong file**: hidden from normal upload lists and future audit inputs, retained for history with who/when/reason; shared-source data and all existing financial/report totals preserved. Archival must be server-enforced, not just a hidden row. While switches remain OFF, do not promise this action works or enable incomplete metadata-only archival. The published signed-in experience was not checked or changed; preview source cannot certify deployed deletion safety. Until the complete safeguards pass, the practice should pause starting an audit and request review of the wrong upload.

## Verification and open limits

- **Approved comparator implementation (same turn):** 45 numeric outcomes + 3 date checks + 2 invariants + 4 underpayment source checks + 4 planted-membership checks + 3 change-history consistency checks = **61 checks** for the unchanged fixture. Future numeric fields, including array leaves, now fail unless observed. Source payer/CPT/DOS/count and planted membership are collected independently by the disposable runner; missing evidence fails. No engine SQL was modified. Benchmark-reference provenance/definition and fictional exclusion seeded-list acceptance remain blocked, not certified by these 61 checks.
- Added 10 negative controls; focused suite **68 passed / 0 failed**. Full correctly split safe suite **768 Vitest + 6 Bun = 774 passed / 4 skipped / 0 failed**; changed-file lint and formatting passed; latest preview build OK. Initial full command mistakenly included two Bun-only suites in Vitest and failed imports; rerun with the CI exclusions and correct Bun runner passed. No failure concealed as a skip.
- Comparator files changed: `tools/golden-compare.ts`, `tools/ci_golden_engine.ts`, `tests/ci-golden-compare.test.ts`; architecture rule updated in `tools/AGENTS.md`. This report and roadmap record the outcome. No content routes or UI changed.
- `tests/ci-golden-compare.test.ts`: 51 passed; `tests/golden_single_source.test.ts`: 3 passed; `tests/financial-preservation.test.ts`: 4 passed. **58 passed / 0 failed.**
- Full suite not rerun for this review-only task. Existing recorded full result: 764 passed / 4 skipped, not fresh evidence.
- No Docker-backed migration/RLS/golden run, fixed PostgreSQL clock provisioning, real-session wrong-upload check, ledger after-projection or rollback rehearsal. No SQL, secrets, switches, theme, engine/math, JSON expectations or publication changed.
- Documentation only: this file, roadmap and the review plan. Comparator additions require standing plan go; SQL always needs separately reviewed complete SQL and SQL go.
