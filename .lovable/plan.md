# Recovery service — reuse-first implementation proposal

## Scope and approval boundary
Paid add-on for UControl’s existing billing clients: compare payer allowances with contracts, pursue shortfalls through Appeals, track actual additional 835 cash, and issue monthly recovery-fee statements.

**Plan only. No application implementation, migrations, fixture uploads, live-data changes, AI calls or publication.** Existing audit engine SQL, audit mathematics, publication gates and the golden **130 lines / $861.02** stay unchanged. New synthetic fixtures use a **separate TEST practice**, as Fiza selected; Summit’s golden inputs remain untouched.

## Reuse and gaps
- **Underpayment audit:** preserve as golden baseline; its audit-run adapter is not an every-835 worklist.
- **Phase 3 contracts:** reuse deterministic calculator, modifiers/reductions, effective versions, locality rates and traces. Service contracts must not enter audit resolution. Existing saves allow more than admins; historical reference evidence needs freezing.
- **Fee schedules:** reuse parsing/validation, not the legacy payer-row replacement. Add accepted/rejected row preview and atomic version activation.
- **835/automatic files:** reuse private storage, BAA/safety gates, matching and connector orchestration. Current remits overwrite each line; add immutable units/allowance/adjustment/correction evidence. Clearinghouse/FHIR stubs are not working integrations.
- **Appeals:** reuse workbench, deterministic templates, verified amounts and exports. Existing appeals require a denial; add a real underpayment source, never a fake denial. No AI calls for service letters.
- **Recovery:** reuse UI/status/evidence, not mutable paid snapshots as accounting. Add service-source links and signed 835 allocations, leaving legacy totals unchanged.
- **Plans/flags:** reuse checks, adding an independent default-off Recovery service entitlement. Monitoring must not automatically enable it.
- **CSV/PDF:** reuse utilities and style; mutable ROI reports are not issued fee statements.

**Access:** service contracts/settings admin-only; appeals actions admin/authorized assigned coder; practices read own findings/recoveries/statements only; sales/delegated enterprise users denied service lines. Record and code disagree on legacy practice Appeals actions; do not change legacy permissions silently. Plan approval covers only this new-service boundary.

## Exact comparison rules
1. Require enrollment, signed applicable BAAs, feature flag and explicitly configured minimum/fee terms. Real uploads remain off until authorized. Missing/ambiguous evidence → **Needs review**, no invented dollars.
2. Select exactly one practice/payer service contract by DOS, inclusive effective dates; reject overlaps and preserve versions. Different imported row dates become date-bounded versions after preview, not conflicting rows.
3. Expected allowance = fixed CPT/HCPCS rate or historical MPFS locality/setting rate × entered percentage × units, with explicit modifier/carve-out/reduction terms. Freeze contract/reference versions and trace. Missing reference or units mismatch → review. 115% means 1.15, not a default.
4. Modifiers 50/51/59/25/XU have no universal factor. Apply entered payer precedence, grouping/ranking and exemptions; ambiguous/unsupported terms → review. Do not assume modifier 51 alone means 50%.
5. Compare explicit line-level **AMT*B6 allowed**, not cash paid. Keep provenance/complete adjustments. Missing B6 or conflicting evidence → review; paid + PR is not automatically authoritative without an approved tested derivation.
6. SQL decimal math: currency-round calculated expected to cents, then difference = expected − allowed. Proposed boundary **difference ≥ positive admin minimum**; no hidden percentage threshold. Negative differences are not underpayments; unset minimum blocks comparison.
7. Deductible/coinsurance never create shortfalls. Denied adjudications/zero allowance go to denial handling. **Zero cash with positive allowance/full patient responsibility is not a denial**; unexplained zero cash → review.
8. Preserve reversal/correction chains and select effective adjudication by explicit linkage, not latest upload. Replay is idempotent; unlinked corrections → review.
9. Retain secondary/COB events but do not compare secondary cash with full primary allowance. Unsupported COB → review until payer-specific rules are approved; primary processing continues.
10. Signed line-linked recoupments reverse related allocations. Retain PLB; never guess line attribution. Unresolved adjustments block affected fees.
11. Findings show payer, masked line, DOS/units, expected/allowed/difference, threshold, contract/reference versions, remit event and trace. Group payer/CPT/version/pattern; label “old rate” only with proof.

Run operational comparison outside audits through the shared calculator—not a second pricing engine.

## Recovery and fee policy — proposals requiring approval
- Identified → Appealed → **Won–awaiting payment** → Recovered; partial receipts show $X of $Y. Wins are not cash.
- Charge only additional, attributed **835 payer cash above pre-service baseline**. Exclude patient responsibility, manual/CSV payments, duplicates/unmatched adjustments and historical backfills. Prevent double allocation across cases.
- Partial receipts earn fees even while open; do not use legacy 95% completion as fee eligibility. Above-shortfall receipts require review.
- No default percentage. Admin enters/version-audits it; proposed range >0–100%, effective prospectively by payment/check date. Existing allocations retain their original rate.
- Fee = eligible cash × percentage, rounded per allocated line to cents, then summed. Monthly statements may show multiple fee versions.
- Recoupments create signed cash reversals and credits at the original rate. Issued statements are immutable; subsequent statements carry credits/negative balances. No Stripe, collection or automatic financial email.

Approval must cover minimum boundary, percentage timing/range, partial cash, rounding and credits. Payer factors must be supplied, not guessed.

## Screens
1. **Admin Contracts:** practice/payer, import loaded/rejected counts and reasons, fixed/% Medicare terms, locality/dates, atomic activation and history; distinguish service from audit versions.
2. **Admin service settings:** entitlement, mandatory fee/minimum, effective dates, audit history and existing fresh two-step for sensitive changes.
3. **Service worklist:** payer/pattern grouping, filters, complete paginated results, evidence and CSV; one-action verified appeal for authorized staff, own-practice read-only view.
4. **Existing Appeals/Recovery:** service links, receipts and partial status; no duplicate rows/retry or changes to annualized audit totals.
5. **Statements in Recovery:** admin preview/issue, practice list/detail, recovered lines/totals, fee versions/credits, CSV/PDF from frozen data; masked references, no unrestricted notes/PHI, audited downloads.

## Tables and migrations proposed
Eight new tables; final columns/SQL follow approval. Import preview is transient; save accepted versions atomically and audit counts.
| Table | Purpose |
|---|---|
| recovery_service_settings | Entitlement, service dates, required minimum |
| recovery_service_fee_versions | Immutable effective percentage/actor/history; no default |
| recovery_service_contract_versions | Existing validated pricing shape/calculator, isolated from audit contracts; frozen Medicare evidence |
| recovery_service_remittance_events | Append-only X12 identity, units, payer role, B6/provenance, cash/PR/CAS, reversal/correction links and unallocated PLB |
| contract_recovery_findings | Versioned comparison evidence/pattern/status, unique on retry |
| recovery_service_allocations | Signed cash/reversals, fee version, evidence, replay protection, existing ledger link |
| recovery_service_statements | Frozen issued client/month headers/totals |
| recovery_service_statement_lines | Allocation/fee snapshots, credit links and no double issuance |

Four migration groups: settings/fees/contracts/access; evidence/findings; additive Appeals/Recovery source links/allocations; statements/exports. Assign next available numbers (source currently ends 0121), with grants → RLS → role policies, byte-identical mirrors and matrix coverage per table/RPC. No SQL applied or authored yet.

Keep legacy remittance writes, audit contracts, engine_underpayment, contract_apply_underpayment, recovery_sync_run and matching unchanged. A service-safe adapter reuses contract_calculate. Dedicated service source guards block legacy snapshot/manual recovery credit. All dollars come from SQL; authorized typed data drives rendering. No new provider keys expected.

## Expected synthetic answers first
Illustrative **test-only** configuration: minimum $1, fee 20%. Neither becomes a client default.
| Case | Input | Expected |
|---|---|---|
| Fixed fee | $100 × 2 units; allowed $190 | $10 identified; $0 fee until recovery |
| Medicare percentage | MPFS $100; 115%; allowed $110 | Expected $115; $5 identified |
| Partial recovery | $10 finding; additional cash $4, then $6 | Partly recovered $4/$10, then $10; fees $0.80 + $1.20, total $2 |
| Deductible | Expected/allowed $100; paid $40 + PR $60 | No finding or recovery fee |
| Denied | Denied status, allowed/paid $0 | Denial, not underpayment |
| Reversal | Reverse the $4 receipt before replacement | Net eligible cash/fee return to $0; issued $0.80 becomes a credit |
| Modifier 51 | Contract reduction factors 1/.5; bases $200/$100; allowed $200/$40 | Expected $200/$50; second line $10 shortfall |
| Minimum boundary | Differences $0.99, $1.00 with minimum $1 | Ignore $0.99; flag $1.00 |

Additional tests: missing/conflicting B6, zero cash/full PR, correction/same-day/replay, units, all five modifiers, contract dates/overlaps, MPFS gaps, secondary/PLB review, over-recovery, fee changes/credits/rounding, statement idempotency and CSV/PDF parity. Manual/CSV/denied/won-only/baseline amounts earn no fee.

Run disposable-database unit/integration/SQL and separate TEST-practice flows; extend role isolation and direct-call plan/flag checks. Golden before/after must remain **130/$861.02**, with identical audit-input fingerprints/engine definitions and no service-contract influence. Full suite/matrix must pass; disclose failures/skips. Verify genuine admin/coder/practice flows, 390/1024/1440, light/dark, keyboard/WCAG AA. Cleanup only approved synthetic fixtures, never Summit.

## Estimate and current verification limits
**5–7 engineering weeks after approval/payer terms:** contracts/access/fixtures, event ingestion, worklist/Appeals/Recovery, accounting/statements, then regression/security verification (some overlap). Estimate excludes BAA/vendor approval, source onboarding, unsupported payer-rule research and blocked test infrastructure; these may extend calendar time.

Source review completed; live schema, signed BAAs, configured connector coverage and new test behavior were not verified. No exact migration SQL authored/applied and no tests run for this new feature. Planning changes only: the plan, project record, roadmap and requirement memory. Implementation and publishing remain blocked on Fiza’s approval.