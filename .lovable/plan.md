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

## Recovery and fee policy proposed for approval
- Workflow: **Identified → Appealed → Won–awaiting payment → Recovered**. Partial receipts show “Partly recovered $X of $Y.” A won appeal is not cash.
- Bill only **additional, line-attributed payer cash on authentic 835 events** above the pre-service baseline. Exclude baseline payments, patient responsibility, manual entries, payment CSVs, duplicated receipts and unmatched adjustments. One cash event cannot fund two recovery opportunities.
- Partial actual receipts are fee-eligible even while the rest remains open; no reliance on the legacy 95% completion threshold. Recoveries exceeding the confirmed eligible shortfall are held for review, not silently charged.
- Fee percentage has **no default**, is explicitly entered per client and versioned/audit-logged. Proposed range: greater than 0 and no more than 100%; changes apply prospectively using payment/check date, with prior allocations retaining their version. No retroactive fees from historical snapshot backfills.
- Fee = attributable recovered cash × applicable percentage, rounded to cents **per allocated statement line**, then summed. Each line stores its percentage/version; a month spanning a rate change may contain multiple rates.
- Reversed recovery creates a compensating cash entry and fee credit at the original charged rate. Issued statements never change; credits appear on a subsequent statement, including negative credit balances. No Stripe, invoice collection or automated statement email in this scope.

**Business sign-off required:** minimum boundary, fee-version timing, partial receipts, rounding and credit treatment above are proposals—not existing business facts. Payer-specific factors must be supplied, not invented.

## Screens
1. **Admin Contracts:** practice/payer, import loaded/rejected counts and reasons, fixed/% Medicare terms, locality/dates, atomic activation and history; distinguish service from audit versions.
2. **Admin service settings:** entitlement, mandatory fee/minimum, effective dates, audit history and existing fresh two-step for sensitive changes.
3. **Service worklist:** payer/pattern grouping, filters, complete paginated results, evidence and CSV; one-action verified appeal for authorized staff, own-practice read-only view.
4. **Existing Appeals/Recovery:** service links, receipts and partial status; no duplicate rows/retry or changes to annualized audit totals.
5. **Statements in Recovery:** admin preview/issue, practice list/detail, recovered lines/totals, fee versions/credits, CSV/PDF from frozen data; masked references, no unrestricted notes/PHI, audited downloads.

## Technical proposal: tables and migration groups
Proposed **eight new tables**; final names/columns and exact SQL follow approval and disposable-database review. Import preview is transient; commit accepted contract versions atomically, with an audit record of accepted/rejected counts.

| Proposed table | Purpose |
|---|---|
| `recovery_service_settings` | Own-practice entitlement/enrollment, service dates and required comparison minimum; no default fee |
| `recovery_service_fee_versions` | Effective-dated client percentage, actor/approval and immutable fee history |
| `recovery_service_contract_versions` | Same validated contract/rate/terms shape and calculator as Phase 3, but isolated from `payer_contracts` so existing audit resolvers cannot consume service contracts; frozen Medicare reference evidence |
| `recovery_service_remittance_events` | Append-only X12 transaction/line identity, payer role, units, B6/provenance, cash/PR/CAS, correction/reversal links; typed PLB events retained without guessed allocation |
| `contract_recovery_findings` | Immutable comparison evidence, pattern/status, source IDs and eligibility; uniqueness across retries |
| `recovery_service_allocations` | Signed cash/reversal allocations to existing ledger rows, fee snapshots, attribution and replay protection |
| `recovery_service_statements` | Immutable issued client/month statement headers and totals |
| `recovery_service_statement_lines` | Frozen allocation/fee lines and credit references, preventing double issuance |

**Four migration groups:** settings/fees/contracts/access; immutable evidence/findings; additive Appeals/Recovery links and allocations; statements/export permissions. Assign next available applied/source numbers after approval (source currently ends 0121). Complete grants → RLS → role policies, byte-identical mirrors and matrix coverage for every new table/RPC; exact SQL drafted only after approval.

Keep legacy remittance writes, audit contracts, engine_underpayment, contract_apply_underpayment, recovery_sync_run and matching unchanged. Service-safe adapter reuses pure contract_calculate; dedicated source guards prevent legacy snapshot/manual Recovered paths from crediting service rows. SQL supplies amounts; rendering uses authorized typed data. No new provider keys expected.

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

Also assert missing B6 review, zero cash/full PR, corrections/same-day checks, replay, unit mismatch/fractional units, all five modifiers, date boundaries/overlaps, Medicare history/locality gaps, secondary/PLB review, over-recovery, fee changes/rounding/credits, statement retries and CSV/PDF parity. No fees on manual/CSV cash, denied/won-only or historical baseline amounts.

Run synthetic unit/integration/SQL tests in a disposable database and the separate TEST practice; extend per-role isolation and direct-call plan/flag tests. Golden before/after: **130 lines/$861.02**, identical audit-input fingerprints and engine definitions, no service-contract influence. Full suite and matrix must pass with failures/skips disclosed. Verify authentic admin/coder/practice flows, 390/1024/1440, light/dark, keyboard and WCAG AA; do not substitute fake sessions for authenticated authorization checks. Cleanup only approved synthetic records; never Summit inputs.

## Estimate and current verification limits
**5–7 engineering weeks after approval/payer terms:** contracts/access/fixtures, event ingestion, worklist/Appeals/Recovery, accounting/statements, then regression/security verification (some overlap). Estimate excludes BAA/vendor approval, source onboarding, unsupported payer-rule research and blocked test infrastructure; these may extend calendar time.

Source review completed; live schema, signed BAAs, configured connector coverage and new test behavior were not verified. No exact migration SQL authored/applied and no tests run for this new feature. Planning changes only: the plan, project record, roadmap and requirement memory. Implementation and publishing remain blocked on Fiza’s approval.