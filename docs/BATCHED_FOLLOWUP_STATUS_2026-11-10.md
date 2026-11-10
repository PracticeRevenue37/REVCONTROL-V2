# Batched follow-up status — 10 November 2026

## Applied retention

- Applied drizzle `0136_admin_retention_setting_creation.sql`, byte-identical mirror `supabase-source/migrations/0137_admin_retention_setting_creation.sql`.
- Verified creation branch installed, anon execute denied, authenticated execute retained. No retention value saved; missing key remains missing. No purge or clock changes.
- You can now enter 90 in Admin → Advanced settings → Data retention, complete fresh verification and save. Genuine signed-in save/role acceptance remains unverified; source and installed routine verified only.
- Rollback: `docs/rollback/2026-11-10_retention_setting_create_rollback.sql`; restores prior routine without removing saved values/history. Not executed.

## Inactive v4 steps

1. Admin → Prompt versions → Chart review → New version.
2. Keep the prefilled v1 prompt unchanged (v1 is currently active).
3. Enter `claude-sonnet-5-5` in the now-editable Claude model field.
4. Click Create version. Confirm v4, correct model and no Active badge. Do not click Activate.
5. If another version is created first, numbering changes: stop rather than call a different version v4.

No temperature/tool fields exist on this screen. Shared requests omit temperature and use strict auto tools for 5.5. v4 is still absent; this task did not create or promote it.

## Regression

Two fixed-seed mixed batches completed: **50/204 v1, 0 failures, 0 schema-invalid, 0 repairs**. v4 not run. Prior 85-case partial evidence was not imported because it lacks the new sealed resume identity/order and rationale fields; this is a new, separately costed run. Seed 20261110; batches25; all204 identities preserved; atomic per-case checkpoint plus batch markers.

Checkpoint: `docs/TIER2_BATCHED_PROGRESS_2026-11-10.json`. Resume from position50 with this file as COMPARISON_OUTPUT, RESUME_COMPARISON=yes, COMPARISON_VERSIONS=1 and CASE_END=75 for the next batch. Requires verified prompt snapshot/key/pricing paths; never store credentials in this result. Resume identity validates fixture/prompt/request-contract hashes. No process remains running.

Failed outputs excluded from matrices; failures reported separately. These are partial detection metrics, not promotion certification.

| Type              |  TP |  FP |  TN |  FN | Precision |  Recall |
| ----------------- | --: | --: | --: | --: | --------: | ------: |
| overcoded_em      |  12 |  19 |  19 |   0 |    38.71% | 100.00% |
| undercoded_em     |   5 |   0 |  39 |   6 |   100.00% |  45.45% |
| unsupported_mod25 |  16 |   0 |  34 |   0 |   100.00% | 100.00% |

Token-cost estimate: **$1.112295** (3 input /15 output dollars per million tokens, saved provider pricing source). p95 **24.66s**. Pricing source was inherited from the previous verified snapshot; no fresh pricing fetch this turn.

### Ten actual overcoded false positives — model-stated reasons

- Original case index 3 (zero-based): The note explicitly states the patient 'came in for the procedure planned at the last visit' with 'No new complaints' and 'Examination limited to the procedure site. No other problems evaluated today.' The encounter is limited to a scheduled procedure without any separate evaluation and management service. There is no problem addressed, no data reviewed, and no medical decision-making documented. The -25 modifier requires a separately identifiable E/M service, which is not supported by this documentation. 99214 is not justified.

- Original case index 84 (zero-based): The documentation states the encounter was 'only for the scheduled procedure' with 'No new complaints' and examination was 'limited to the procedure site. No other problems evaluated today.' This describes a procedure-only visit with no significant separately identifiable E/M service. All three MDM elements (problems, data, risk) are minimal or absent. No E/M code is supported when the visit is solely for a planned minor procedure without evaluation or management of new or ongoing problems.

- Original case index 96 (zero-based): The documentation clearly states the patient came only for a scheduled procedure, with no new complaints and examination limited to the procedure site. No evaluation and management work beyond what is inherent to the procedure is documented. The MDM elements are all minimal (problems, data, risk). No independent E/M service is supported. When modifier 25 is used, the E/M must be a significant, separately identifiable service beyond the procedure's usual pre/post-operative work. Here, no such service is documented.

- Original case index 105 (zero-based): The documentation shows the patient presented only for a scheduled procedure with no new complaints and no evaluation or management of problems beyond the procedure site. The MDM is straightforward: minimal problems (scheduled procedure only), minimal data (none documented), and minimal risk (minor procedure). A level 4 E/M (99214) requires moderate MDM, but this encounter supports at most straightforward to low MDM. Given the limited nature documented, a 99212 is more appropriate, though even this may be generous given the procedure-only nature. The modifier 25 on 99214 indicates a significant, separately identifiable E/M service, but the documentation does not support significant separate E/M work beyond the procedure.

- Original case index 114 (zero-based): Documentation shows patient came only for scheduled procedure with no new complaints, no evaluation of problems, and examination limited to procedure site only. This represents minimal/straightforward MDM that does not meet 99213 requirements. A 99211 (minimal service) would be more appropriate for procedure-only visit with limited examination, or the procedure alone without a separately identifiable E/M. The modifier 25 requires significant, separately identifiable E/M service; this documentation does not support that threshold.

- Original case index 39 (zero-based): The documentation explicitly states the patient 'came in for the procedure planned at the last visit' and 'No other problems evaluated today.' This is a procedure-focused visit with minimal E/M component. The MDM shows minimal level in all three elements (problems, data, risk), supporting at most straightforward MDM. For a 99214 (moderate MDM), 2 of 3 elements must be at moderate level. Here, problems are minimal (no new or existing problems addressed), data is minimal (no independent data), and risk is at most low (minor procedure). No time is documented. The supported level is 99212 (straightforward MDM for established patient). The billed 99214 is an overcode by 2 levels.

- Original case index 56 (zero-based): The documentation describes a scheduled procedure-only visit with no new complaints and examination limited to the procedure site. The level of service shows minimal problem (procedure-only visit), minimal data, and minimal risk. This supports at most a 99211 (nurse visit) or possibly no separate E/M. The billed 99212 requires at least 2 of 3 MDM elements at straightforward level, which typically requires at least one self-limited/minor problem. A procedure-only visit with no evaluation of problems does not meet 99212. Modifier 25 is applied but the separately identifiable E/M is not sufficiently documented above and beyond the decision for the procedure already made at a prior visit.

- Original case index 134 (zero-based): The documentation explicitly states the patient came only for a scheduled procedure with no new complaints and no evaluation of other problems. The exam was limited to the procedure site. There is no separately identifiable E/M service documented beyond the pre-procedure evaluation inherent to the procedure itself. A separately billable E/M with modifier 25 requires a significant, separately identifiable service beyond the procedure. The note does not support a distinct E/M service.

- Original case index 61 (zero-based): The documentation describes a scheduled procedure visit with no evaluation or management of any medical problem. The patient states 'here only for the scheduled procedure' and 'No new complaints.' Only a limited exam of the procedure site was performed. MDM shows minimal problems (scheduled procedure only, no new or existing problems addressed), minimal data (none documented), and minimal risk (cryotherapy is minor). This supports straightforward MDM at best, which would be 99212 for an established patient. No time is documented to support time-based coding. 99204 (new patient, moderate MDM) is not supported—this is an overcode. Modifier 25 is also inappropriate because there is no separately identifiable E/M service beyond the usual pre/post-procedure work.

- Original case index 166 (zero-based): MDM problems: 'Two self-limited problems' = straightforward per 2021 guidelines (minimal or self-limited). Data: 'Reviewed the prior visit note' = limited (review of external records or independent historian, 1 point in category 1). Risk: 'Low risk: over-the-counter hydrocortisone cream' is documented as low, but OTC drug management is minimal risk per AMA guidelines. Taking the physician's stated 'low risk' at face value yields low risk. Overall MDM requires 2 of 3 at level: problems=straightforward, data=limited, risk=low. This gives straightforward overall (only 1 element at low or above). 99212 is supported. 99213 requires low MDM (2 of 3 at low). No time documented to use time-based method.

## Summit ledger

Archive verified817+3; live ledger817/$46,534.75; full ledger JSON matched archive, no active audit, incoming FK only recovery_events, no ledger/event user triggers found. Reset **not performed**: complete bounded reset/restore SQL has not been authored/shown for separate SQL go. No rows/events/financial inputs/reports changed.

Canonical upsert **not implemented**. Existing line keys suppress repeats but do not update; aggregates still use run/title keys. A/R finding lacks payer/bucket/period; engine metrics may supply context but need exact allocation. NCCI retains second-side line IDs but not full pair/value allocation. Do not guess dollar splits. Docker unavailable, no disposable idempotency/role/Summit acceptance. No report republished for testing.

## Data selection and held QA

Selected-input plan/exception proposal unchanged, unapplied; complete executable snapshot SQL remains blocked on typed source/output identity and disposable validation. No checkbox facade or archival implemented.

Aliza's full unchanged held SQL and statement explanations were pasted in the approved combined plan. `docs/QA_FOLLOWUP_PROPOSED.sql` remains untouched/unapplied. No QA settings/reference-list changes.

## Tests, failures and files

- Focused batch/tool tests21passed after correcting an initial batch-mixing failure. Initial round-robin exhausted one category; bounded fixed-seed shuffled candidate validation now enforces all types plus controls in every25/remainder batch.
- Full safe suite770Vitest +6Bun = **776passed /4skipped /0failed**; changed-code lint clean; latest preview buildOK.
- One initial read query used a nonexistent identified column; corrected, no writes. Root AGENTS architecture note rejected by size limit, so not saved; tools architecture note saved.
- No real authorized prompt creation or retention save browser acceptance; no SQL/RLS/golden acceptance; no claim that these skipped checks passed.
- Files: runner, new tools/tier2-batches.ts + tests/tier2-batches.test.ts, tools/AGENTS.md, Prompts creation field, applied migration/mirror + generated types, progress/status documents, roadmap/project record.
- Rollback non-DB: revert the editable model field and batching changes if required; retain paid regression results and prior partial evidence. No key/secret/provider configuration changed.
- Remaining: v1 remaining154 cases, user-createdinactivev4 +204cases, reset SQL/rollback, canonicalidentitySQL/test, full selected-inputSQL, genuineauth/disposableacceptance.
- No engine SQL/math, existing RLS, theme, switches, prompt activation or publication changes.
