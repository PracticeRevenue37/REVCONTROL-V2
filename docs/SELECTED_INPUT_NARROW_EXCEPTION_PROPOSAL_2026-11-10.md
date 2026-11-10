# Narrow input-binding exception — proposal only

Fiza selected **Propose narrow exception** after approving the selected-files plan. This permits a proposal, not an engine edit, database application, switch enablement or publication.

## Exception requested

Allow new selected-run execution entry points and copies of the existing input readers, differing **only in input relation/helper identifiers and sealed-run context routing**. Preserve every calculation, threshold, reference selection rule, annualization expression, source precedence and output field. Preserve the existing 12 engines plus preparation-time SAM check. Existing engine definitions and existing RLS remain unchanged; do not redirect ordinary practice/financial screens or legacy historical reports.

This is deliberately different from changing the existing engines' global search paths. It isolates the selected-run path without silently altering every current audit. Approval to apply the resulting complete SQL is separate.

## Proposed execution contract

1. Accept explicit practice-owned parsed file IDs; validate all IDs and required coverage. Build a sealed normalized snapshot by replaying only the retained bytes/mappings for those files through existing transformations, in a bounded queued task. Never rebuild it by filtering today's overwritten canonical rows.
2. Maintain typed, durable source snapshots and a run/file manifest. Resolve overlapping X12/CSV sources inside that chosen set only. Snapshot required provider/payer/location/questionnaire/contract/reference/settings context; unselected uploaded fees, roster, A/R or payment data cannot supply missing inputs.
3. A selected-run database wrapper verifies the sealed run, organization, approved queue job/lease and feature/plan gates before invoking selected-run readers. Establish context within that **same database transaction**, anew for every queue stage/retry. A browser-supplied context variable is never authorization. Do not rely on pooled connection state across requests.
4. Input relations resolve only to the verified snapshot. Missing context, missing dependency, incomplete snapshot or unknown read relation raises a fixed error; no fallback to `public` financial input tables.
5. Selected copies of engine/read helpers keep output writes explicitly directed to the existing run-keyed outputs, after proving snapshot-to-canonical identity mapping. They must not modify practice-wide claims, payments, appeals or recovery evidence. Pure calculation helpers remain shared only if they contain no mutable input reads.
6. Preparation, readiness/data-quality, repeat audit fingerprints, historical allowance, contract calculation, scoring and payload creation use the same snapshot. Current-date checks use the approved fixed-clock test mechanism in disposable tests, not a changed production formula.
7. Save exact files/period and safe display labels into each new report payload. Start fresh/archive/restore affects future selections and active duplicate checks only. Existing report payloads, totals and publication state remain untouched.

## Complete SQL package requirements

No executable partial SQL is attached: the approved plan forbids applying a manifest-only or view-only package that does not enforce isolation. The full reviewed SQL must include all of the following together:

- Immutable manifest/snapshot schema with explicit grants, deny-by-default new-table policies, tenant checks, seal validation and no destructive financial cascades.
- Complete typed input relation coverage and selected copies of the 12 engines, SAM preparation, historical allowance, contract/source readers, data-quality/fingerprint helpers and payload path. Use an explicit read/write identifier inventory, not blind textual replacement.
- New selected-start/queued-stage wrappers with server-verified run/job authorization and transaction-local context, plus source identity mapping safe for output foreign keys and downstream appeals/recovery.
- Bulk archive/30-day admin restore, fresh two-step authorization, hash-chain logging, active-work conflict checks, ZIP closure and restoration hash-conflict handling.
- Active-only content-hash duplicate rules across browser/binding/parser/ZIP/connectors; retain the existing per-practice/hash advisory lock.
- Default-OFF product gates and Plans & limits enforcement; no flag enabled by the proposal.
- Restore-window/retention alignment, with purge dry-run only.

### Current boundaries the SQL must cover

All current entry functions and dispatcher bind `public`. `v_audit_lines` has no run/file predicate. `line_expected_allowed` reads practice historical rows; contract helpers have explicit public dependencies; payload building reads mutable financial inputs. Changing just one view/helper is incomplete.

Current helper signatures include:

- `line_expected_allowed(uuid, uuid, text, numeric, numeric)`
- `contract_apply_underpayment(uuid)` and `contract_claim_expected(uuid, uuid)`
- `contract_report_evidence(uuid)` and `build_report_payload(uuid)`
- `data_quality_issues(uuid)`, `data_quality_report(uuid)`
- `free_audit_fingerprint_values(uuid)`, `check_repeat_free_audit(uuid, uuid)`
- `screen_sam(uuid)`, `_run_ctx(uuid)` and `start_audit()`

`contract_calculate(jsonb, jsonb)` has no function-local search path; inventory its dependencies before treating it as a safely shared pure helper.

## Rollback and risks

**Rollback strategy:** keep gates OFF, drain/block new selected-run starts, disable selected-only entry grants, and retain snapshots/manifests for any already-created reports. Existing engine definitions and historical payloads should require no restoration because this proposal leaves them unchanged. Restore exact prior archive/hash/orchestration routine definitions and grants if those were changed. Never discard snapshots or reactivate an all-files fallback for a selected run.

**Pre-apply rollback evidence:** capture all touched current function definitions, owners, grants, configuration and policies; save them with the final SQL. Read-only signature/hash inventory exists in this review, but is not a substitute for the complete rollback file at application time.

**Unresolved implementation risks:** source IDs from older bytes can differ from surviving canonical IDs; output foreign keys and recovery evidence must not point to invented rows. Typed snapshot readers must preserve PostgreSQL composite types and read/write behavior. Security-definer copies need explicit protected schema permissions and no temporary-object name shadowing. Reintroducing the slow demo-view model is not approved; prove query plans/runtimes before recommending any routing implementation.

## Acceptance before SQL go

- Parser/mapping/output comparison against existing transformations and source precedence, including separate charge/payment files and older overwritten uploads.
- Every selected-run read checked against the allowlist, every output write checked against existing run/tenant scope; missing context fails closed.
- Disposable per-role/negative-control matrix; cross-practice IDs rejected; no new direct snapshot access.
- Old payload hashes unchanged; archive/reupload/new audit uses new file IDs only; complete fixed-as-of golden comparison (2026-09-15, 130 lines/$861.02).
- Engine calculation-token equivalence excluding only approved input identifiers, plus representative SQL output/performance comparison for all 13 checks.
- Restore boundary/races and active-only hash rules; queue retry snapshot stability and late-upload immunity.

**Status:** proposal saved; no SQL or application implementation. Full executable SQL/rollback is not yet ready: typed snapshot/source-identity coverage and disposable validation remain unresolved, and Docker is unavailable. Existing safe tests passed 774 with 4 skipped; they do not certify this architecture. No application, engine, RLS, math, theme, switch, upload, report or publication changes.
