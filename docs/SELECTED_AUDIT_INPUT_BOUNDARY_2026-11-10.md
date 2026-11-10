# Selected audit inputs — blocking review

## Outcome

The approved phase-one gate is blocked. Selecting files cannot be enforced by the present engines without a separately approved input-binding change or separate execution infrastructure. No application code or SQL was changed/applied. Do not ship a selector that records intent while engines still read all practice data.

Read-only database evidence on 10 November 2026 confirms:

- All 12 engine entry functions, plus the underpayment legacy implementation, use `search_path=public`. The 13 product checks are not 13 independent SQL entry functions; preserve the existing check mapping.
- `run_engine`, `start_audit`, `_run_ctx` and `build_report_payload` also use `public`.
- `v_audit_lines` joins shared `claim_lines`, `claims`, `payers` and `denials` without a selected-file/run membership condition.
- `_run_ctx` calls the retained `summit_audit_context`, which only sets a transaction-local run variable. The public view does not read that variable; it is not working selection isolation.
- No `archive_uploaded_file` or matching file-restore routine exists in the queried database. `files` has `content_sha256` but none of `deleted_at`, `deleted_by`, `delete_reason`, `period_start`, `period_end` in the queried column set.
- `bind_upload_content` already serializes same-practice/hash checks with an advisory transaction lock, but checks active statuses without an archive predicate.
- `uploads.accept_real` remains false. Other switches were not changed or claimed to be OFF.

## Input/dependency inventory

The following is a review inventory, not proposed replacement calculation SQL. The read-only relation extraction was corroborated against the source; temporary tables, local variables and words from comments are not input relations.

| Check/engine boundary                   | Financial upload reads                             | Additional mutable context / risk                                                                                                          |
| --------------------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Denials                                 | `v_audit_lines`, joined denials/payments           | Payers, prior trend reads; run dates alone do not isolate selected sources                                                                 |
| A/R                                     | Latest `ar_snapshots`, claims/lines/remits/denials | Payers; latest practice snapshot and charge lookback can come from unselected uploads                                                      |
| Underpayment                            | `v_audit_lines`, `fee_schedules`                   | Payers, Medicare rates, settings; `contract_apply_underpayment` explicitly reads public contracts, claims, lines, calculations and reports |
| E/M distribution                        | `v_audit_lines`, `cpt_frequency`, fee schedules    | Organization specialty, providers, peer benchmarks, Medicare reference rates                                                               |
| Modifier use                            | `v_audit_lines`                                    | Providers, Medicare/global rules, NCCI pair reference                                                                                      |
| NCCI                                    | `v_audit_lines`                                    | Providers, NCCI PTP/MUE reference tables                                                                                                   |
| ICD-10                                  | `v_audit_lines`                                    | Providers, effective ICD releases/codes, LCD reference; service-date reference must stay fixed                                             |
| Data hygiene                            | `v_audit_lines`, claims, A/R                       | Locations, providers/provider locations and payers; duplicates/source coverage must be selected-data scoped                                |
| Specialty rules                         | `v_audit_lines`, A/R                               | Organization specialty, payer context, specialty rules and NCCI reference                                                                  |
| Exclusion                               | Uploaded staff roster                              | Active providers, exclusion checks and LEIE version; registry preparation also has external/reference dependencies                         |
| Enrollment                              | Medicare activity from `v_audit_lines`             | Providers, locations, NPI lookups and questionnaire responses                                                                              |
| Workflow                                | `v_audit_lines`                                    | Questionnaire responses/questions; source-dependent dollar inputs must remain selected                                                     |
| SAM screening (preparation, 13th check) | Uploaded staff roster                              | Active providers, `ref_sam`/dataset version and exclusion checks; termination uses current date, not selected-file DOS                     |

NCCI and ICD-10 also call `line_expected_allowed`, whose historical allowance fallback reads practice claims/lines outside the run period. That helper and the external NPI preparation/cache must be included in any binding review. Source references: `supabase-source/migrations/0005_audit_engines.sql:12–24`, `0099_remaining_functions_base_tables.sql:3–6`, and preparation at `src/backend/fns/audit-worker.server.ts:37–50`.

### Non-engine stages that also need the same sealed context

- `start_audit` takes no file selection and computes claim periods/payer coverage from shared tables (`0126_repeat_free_audit_detection.sql:127–184`).
- Server start preflight uses all practice parsed types, claim count and `data_quality_report` (`start-audit.server.ts:126–160`). Data-quality and repeat-audit fingerprint helpers must use the selected dataset, not merely receive an ID list.
- Parser claims/lines upsert by canonical claim/line keys; payments/denials overwrite line-keyed rows and update paid/allowed values. A/R overwrites a practice/as-of/payer/bucket row; fee uploads replace payer rates. Selecting an older file cannot recover its prior normalized values from today's rows.
- Claims reload replays practice payment/denial files (`parse-file.server.ts:1987–2001`); that replay must not import unselected sources into a new snapshot.
- Queue preparation, engine execution/retries, scoring, narrative and publication are separate requests (`audit-worker.server.ts:38–118`). Request-local or pooled-connection context cannot replace durable input snapshots.
- `build_report_payload` still reads practice claims/lines/remits/A/R/providers/organization alongside run findings and metrics. New provenance must be frozen into the new report; historical payloads must not be rebuilt.
- Snapshot findings must preserve/reconcile claim identities for existing appeals, recovery and contract calculations. A hidden execution organization is not an approved shortcut.

## Exact exception requiring a decision

**Potential narrowly scoped exception:** permit reviewed changes to input relation binding/helper routing only, so every selected run reads sealed snapshot relations while existing engine calculation statements, thresholds, annualization and outputs remain unchanged. This necessarily conflicts with the present locked engine binding (`SET search_path=public`) and explicit `public` helper reads; it is not currently authorized.

Fiza subsequently chose **Propose narrow exception**. The proposal is saved in `docs/SELECTED_INPUT_NARROW_EXCEPTION_PROPOSAL_2026-11-10.md`: new selected-path reader copies, unchanged existing engines/RLS/math, complete snapshot coverage and separate SQL go. Permission is to propose only; implementation/application remains unapproved and full executable SQL is not ready.

It is not sufficient to alter only `v_audit_lines`, `_run_ctx`, dates, or RLS. All direct source reads, helper/contract/preflight/report dependencies must be covered. Do not reintroduce the removed demo-view scheme: any proposed binding architecture needs a new review, execution-plan/performance evidence and full golden/role acceptance.

If that exception is refused, the feature remains blocked unless separate infrastructure is approved to execute byte-identical SQL against a complete isolated snapshot. That alternative requires hosting, authentication, reference/configuration replication and safe output identity import. No infrastructure was provisioned.

## SQL / rollback status

- No new executable SQL authored: the approved plan explicitly forbids partial selection metadata migrations before resolving this gate.
- Existing `docs/FINANCIAL_PRESERVATION_PROPOSED.sql` remains unapplied. It is not evidence that archival works today and does not include bulk Start fresh/30-day restore.
- After the binding decision: produce one complete selected-input schema/orchestration proposal and exact current routine/ACL rollback; separate archive/restore and active-source duplicate proposals with their rollback. Include deny-by-default new-table grants/policies and role-matrix tests without changing existing RLS.
- No rollback execution is needed for this review: no database, storage, file archival, input or report mutation occurred.
- Retention purge remains dry-run only. No purge was invoked.

## Files and validation

- Files touched: approved plan (automatically archived), `roadmap.md`, this review document, and the project record entry.
- Focused existing tests: **75 passed / 0 failed** across golden comparator, upload hash/source/duplicate and financial-preservation suites.
- Full safe suite: **768 Vitest + 6 Bun = 774 passed / 4 skipped / 0 failed**. These are existing tests, not acceptance of an unimplemented feature. No rule or application implementation changed, so no new behavior tests were fabricated.
- Docker unavailable. Disposable SQL/RLS, actual Summit archive/re-upload/audit, sealed-input golden comparison and real authorized end-to-end checks **not run**. No fallback to the live database.
- No UI changes, so viewport/theme/accessibility acceptance for the proposed selector/restore remains pending.
- Future surfaces: `src/types.ts` (`ReportPayload`), `src/components/report/ReportView.tsx`, `src/components/report-rcm/Report.tsx`, `src/lib/report-to-rcm.ts`, portal/admin report consumers and the Files section in `src/pages/admin/OrgDetail.tsx`; no new route is required for this scope.
- No AI/provider calls, switches, settings, migrations, uploads, audit starts, report republication or site publication.

## Pending work and blockers

1. Execution binding decision: selected-only inputs cannot be enforced under the current boundary lock.
2. Complete SQL/rollback and separate backup + SQL go after that decision.
3. Implement selector, snapshot/orchestration, Start fresh/admin restore, active-source hash checks and frozen report provenance only after approved isolation is proven.
4. Docker/disposable environment, fixed-clock/reference fixtures and authorized TEST session for full golden/role acceptance. Preserve `docs/golden_expected.json`, fixed as-of 2026-09-15 and 130 underpaid lines / $861.02.
