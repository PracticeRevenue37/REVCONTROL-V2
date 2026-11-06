# Recovery service — reuse-first implementation proposal

## Scope and approval boundary
Paid add-on for UControl’s existing billing clients: compare payer allowances with contracts, pursue shortfalls through Appeals, track actual additional 835 cash, and issue monthly recovery-fee statements.

**Plan only. No application implementation, migrations, fixture uploads, live-data changes, AI calls or publication.** Existing audit engine SQL, audit mathematics, publication gates and the golden **130 lines / $861.02** stay unchanged. New synthetic fixtures use a **separate TEST practice**, as Fiza selected; Summit’s golden inputs remain untouched.

## What we reuse, and the gaps
| Existing capability | Reuse | Gap to close |
|---|---|---|
| Underpayment audit | Keep existing results and use as regression baseline | It is audit-run based, not an every-835 service worklist. Do not call its audit adapter for this service. |
| Phase 3 contracts | Deterministic calculator, term validation, modifier/reduction configuration, Medicare locality rates, effective-date/version patterns and evidence display | Existing contract activation can affect audits; service contracts must be isolated. Current save/activate permits more than admins. Historical Medicare evidence needs freezing. |
| Fee-schedule upload | CSV parsing and validation facilities | Legacy upload replaces payer rows. New service imports need a row-by-row accepted/rejected preview and immutable versions, not this replacement path. |
| 835 import | Private storage, safety/BAA gates, claim matching and parsing infrastructure | Current remits are overwritten per claim line. Units, allowance provenance, signed adjustments, correction chains, secondary history and provider adjustments are incomplete. |
| Automatic files | Existing connector registration, deduplication, processing and background orchestration | Enable only working configured sources; clearinghouse/FHIR stubs are not functioning integrations. Private drop is not a remote SFTP connection. |
| Appeals | Workbench, letter templates, number verification, PDF/CSV and outcome workflow | Existing appeals require a denial. Add a genuine underpayment source; never create a fake denial. Service letter creation remains deterministic, with no AI transmission. |
| Recovery | Existing ledger UI, evidence, Won–awaiting-payment state and partial-payment display | Current matcher uses later paid snapshots, not cumulative signed transactions; cannot be a fee basis. New service rows need a dedicated source and 835-only accounting without changing legacy totals. |
| Plans and flags | Organization-aware feature flag, server and database plan checks | Add an independent Recovery service entitlement; Monitoring must not grant it automatically. New RPCs/tables need explicit checks. |
| Exports | Existing CSV/PDF tools and REVLENS presentation | ROI report is mutable and is not a fee statement. Statements need frozen line/fee snapshots and credits. |

### Important access boundary
The project record says Appeals actions are coder/admin-only, while inspected application checks also permit practice users. This plan does **not** silently fix or widen legacy access. For the new service, **admins operate contracts/settings; admins and authorized assigned coders pursue appeals; practices read their own progress/statements only; sales and delegated enterprise users get no service line access**. Approval of the plan approves this new-service boundary, not a site-wide role change.

## Exact comparison rules
1. **Eligible evidence:** require the add-on, signed applicable BAAs, an enabled feature flag, valid client terms and a matched primary-payer adjudication. Real uploads remain off until explicitly authorized. Missing/ambiguous contract, units, locality, rate, payer or line attribution means **Needs review**, not an invented dollar result.
2. **Contract selection:** practice + payer + date of service, inclusive effective-from/to dates; exactly one applicable service contract. Reject overlapping versions. Existing versions stay immutable. If an import contains different row dates, split into valid date-bounded versions; reject conflicting intervals before saving.
3. **Expected allowance:** fixed CPT/HCPCS rate or approved historical MPFS locality/setting rate × contract percentage × units, with explicitly configured modifier/carve-out and multiple-procedure rules. Snapshot contract/reference versions and each calculation step. Missing historical MPFS means Needs review. A 115% contract uses multiplier 1.15, not a product default.
4. **Modifiers:** 50, 51, 59, 25 and XU do not have universal pricing factors. Apply the payer’s entered terms in an explicit order; use contract-defined grouping/ranking and exemptions for reductions. Ambiguous modifier rates, unsupported terms or submitted/adjudicated unit disagreement go to review. Never infer a blanket 50% reduction from modifier 51 alone.
5. **Allowed amount:** use explicit line-level 835 `AMT*B6` and retain its source. Paid cash is not allowance. If B6 is absent, do not automatically treat paid + PR as authoritative; retain adjustments and send to review unless a separately approved, tested derivation exists. Conflicting allowance/adjustment evidence also requires review.
6. **Variance:** SQL decimal arithmetic; currency-round expected allowance to cents after configured calculation steps, then `difference = expected − allowed`. Proposed minimum boundary: **flag difference ≥ the admin-set positive minimum**; no hidden percentage threshold. Negative differences are not underpayments. No minimum configured means comparison cannot start.
7. **Patient responsibility/denials:** deductible and coinsurance never create a shortfall. Denied adjudications/zero allowance go to denial handling, not this worklist. **Zero insurer cash with positive allowance and full patient responsibility is not a denial.** Zero insurer cash with unexplained responsibility goes to review.
8. **Reversals/corrections:** preserve original events; use explicit reversal/corrected-claim linkage to select the effective adjudication. Never select only “latest upload.” Replayed event imports are idempotent. Unlinked corrections/recoupments require review.
9. **Secondary payers:** retain and classify secondary/COB events, but never compare secondary cash with the full primary contract. Unsupported COB cases stay Needs review until a validated payer-specific rule exists. Primary cases continue normally.
10. **Recoupments:** signed line-attributed adjustments reverse matching recoveries. Provider-level PLB is retained but not assigned to a claim by guesswork; unresolved allocations block affected fees and appear in review.
11. **Finding evidence:** payer, masked claim line, service date, units, expected/allowed/difference, threshold, contract version, reference version, remittance event and calculation trace. Group by payer/CPT/version/reduction pattern, with an “old contract rate” label only when evidence proves that rate.

These operational comparison calculations run outside audits, using the shared pricing calculator—not a second payer-pricing engine.

## Recovery and fee policy proposed for approval
- Workflow: **Identified → Appealed → Won–awaiting payment → Recovered**. Partial receipts show “Partly recovered $X of $Y.” A won appeal is not cash.
- Bill only **additional, line-attributed payer cash on authentic 835 events** above the pre-service baseline. Exclude baseline payments, patient responsibility, manual entries, payment CSVs, duplicated receipts and unmatched adjustments. One cash event cannot fund two recovery opportunities.
- Partial actual receipts are fee-eligible even while the rest remains open; no reliance on the legacy 95% completion threshold. Recoveries exceeding the confirmed eligible shortfall are held for review, not silently charged.
- Fee percentage has **no default**, is explicitly entered per client and versioned/audit-logged. Proposed range: greater than 0 and no more than 100%; changes apply prospectively using payment/check date, with prior allocations retaining their version. No retroactive fees from historical snapshot backfills.
- Fee = attributable recovered cash × applicable percentage, rounded to cents **per allocated statement line**, then summed. Each line stores its percentage/version; a month spanning a rate change may contain multiple rates.
- Reversed recovery creates a compensating cash entry and fee credit at the original charged rate. Issued statements never change; credits appear on a subsequent statement, including negative credit balances. No Stripe, invoice collection or automated statement email in this scope.

**Business sign-off required:** minimum boundary, fee-version timing, partial receipts, rounding and credit treatment above are proposals—not existing business facts. Payer-specific factors must be supplied, not invented.

## Screens
1. **Admin → Contracts:** practice/payer selector, upload preview with loaded/rejected rows and reasons, fixed/% Medicare terms, locality, effective dates, activate/version history. Service versions clearly separate from audit contracts.
2. **Admin → Recovery service settings:** client enrollment/entitlement, required fee % and minimum difference, effective dates, audit history and existing fresh two-step verification for sensitive changes.
3. **Recovery service worklist:** payer/pattern grouping, date/status filters, paginated complete results, evidence drawer and CSV. Admin/assigned coder creates a verified appeal with one action; practice view is read-only and own-practice only.
4. **Existing Appeals/Recovery:** service-source links and receipts, with service totals separate from annualized audit totals. No duplicate appeal or recovery row on retry.
5. **Statements inside Recovery:** admin preview/issue and practice list/detail; recovered lines, totals, fee versions/amounts, credit entries, CSV/PDF from the same frozen payload. Mask references and exclude unrestricted notes/PHI; audit downloads.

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

**Proposed migration sequence:** (1) settings/fees/service contract registry and access; (2) append-only evidence and findings; (3) additive Appeals/Recovery source links and allocation accounting; (4) statements and export/read permissions. Use the next available applied/source numbers at implementation; current source ends at 0121, so do not reserve numbers now. Every migration is complete, mirrored byte-for-byte and includes grants, RLS and role-specific policies. Extend the existing isolation matrix for every new table/RPC.

Keep legacy remittance writes, audit contracts, `engine_underpayment`, `contract_apply_underpayment`, `recovery_sync_run` and existing recovery matching unchanged. Reuse pure `contract_calculate` with a service-safe adapter; add narrowly scoped service ingestion/accounting routines. Service-linked ledger/appeal guards prevent legacy snapshot triggers or manual Recovered actions from crediting fee-bearing rows. SQL supplies all amounts; shared rendering receives authorized typed data. No new provider keys are expected.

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
**5–7 engineering weeks after approval and required payer terms**, roughly: 1 week contract/access/expected fixtures, 1–2 weeks evidence ingestion and adjustments, 1 week worklist/Appeals/Recovery, 1 week accounting/statements, 1–2 weeks golden/security/browser verification. Estimate excludes BAA/vendor approval, source onboarding, unsupported payer-rule research and blocked test infrastructure; these may extend calendar time.

Source review completed; live schema, signed BAAs, configured connector coverage and new test behavior were not verified. No exact migration SQL authored/applied and no tests run for this new feature. Planning changes only: the plan, project record, roadmap and requirement memory. Implementation and publishing remain blocked on Fiza’s approval.