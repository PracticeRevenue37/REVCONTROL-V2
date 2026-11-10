# Payer contracts and expected payments

## Outcome

Add payer contract setup, explainable per-line expected allowances, contractual variance analytics and Contract health. Preserve current underpayment results exactly wherever no new applicable contract exists. No unrelated audit engine or dollar logic changes. Do not publish.

## Contract setup

- Practice-scoped, versioned contracts: payer/plan classification, percent-of-Medicare or uploaded schedule, effective dates, locality, facility/nonfacility applicability, procedure-reduction groups, modifier rules and carve-outs.
- Retain old versions; reject overlapping active terms and ambiguous rate matches. Upload new schedules into a contract version rather than replacing historical evidence.
- Define reduction eligibility, ranking, percentages, exceptions and modifier combination/order explicitly. Modifier 59 does not automatically waive a reduction; no universal assumptions for 50/51/59.
- Admin can edit each practice’s commercial Medicare benchmark, default **120%**. Medicare Advantage uses **100%**; Medicaid is excluded. Commercial below 100% reads **Below Medicare** in red; below the configured commercial benchmark reads **Below benchmark**. Status always appears in words.

## Expected allowance and compatibility

- SQL resolves the contract applicable on each service date, procedure/modifier combination and facility setting.
- Medicare basis uses the authoritative locality-adjusted CMS rate for the service-date year, then the contract multiplier. Uploaded schedules use the explicit contract rate. Apply documented modifier and multiple-procedure rules in their recorded order; retain unrounded intermediates and round final line allowances consistently to cents.
- Store the base rate, units, contract/reference versions, locality, adjustments, reduction rank and final result per audit line. Reports explain “Expected $X because …” from stored evidence, never AI.
- Keep the current allowed-amount comparison: **expected allowance − payer allowed amount**. Patient responsibility is not payer underpayment. Preserve current flag thresholds and annualization.
- With no applicable new contract, execute the unchanged legacy lookup/reduction path, including existing uploaded schedules. Missing data for an applicable new contract shows **Not evaluated**, not zero and not a silent fallback to a different contract.
- Current reference data has only locality `00` for 2026. Add validated official locality-rate import/coverage checks; locality-adjusted published rates already include GPCI and must not be adjusted twice. Unavailable locality/year remains explicitly unavailable.

## Analytics, report and Contract health

- Contractual variance by payer, CPT and service month; total period variance separate from annualized report figures; masked underpaid-line worklist and appeal candidates.
- Formula-safe payer-representative CSV includes masked claim reference, CPT/modifiers, expected/allowed/variance and calculation explanation; audited download with existing identity confirmation. Do not send it automatically.
- Contract health distinguishes **payer allowing below contract** from **contract below Medicare benchmark**. Medicare percentage is a benchmark, not an invented commercial market rate. Missing Medicare rates show unavailable; Medicaid is excluded from benchmark analysis, not contractual variance.
- Practices see line/variance evidence only for published reports. Staff can review authorized unpublished results. Contract edits never rewrite published report payloads; new audits/reports use new versions.
- Preserve REVLENS design; use existing practice/admin layouts and page-wrapper conventions; verify 390/1024/1440 screens.

## Technical and security

- Add numbered, complete migrations for versioned contracts/rates/rules, per-practice benchmark settings and run-specific calculation snapshots. Every new table gets explicit grants and RLS.
- Owners manage their practice contracts; members read their own; assigned coders and admins access authorized practices; sales have no claim-level access. Sensitive activation/settings/exports use verified sessions, applicable staff MFA, step-up and audit logs.
- SQL calculator supplies the contract-enabled branch of `engine_underpayment`; preserve a verbatim legacy branch for no-contract compatibility. Do not change other engines, payment ingestion or published payloads.
- Reuse existing private upload/content-validation infrastructure and server-only registry. No new external secrets or AI dependency. Update backend AGENTS and exact-SQL documentation.

## Verification and completion

- Generate the existing synthetic Blue Cross dataset and capture exact golden line count and variance before editing; compare no-contract results before/after and contract-enabled schedule results to that same oracle.
- Two-procedure fixture: base allowances $200 and $100; documented 100% primary/50% secondary produces **$200 and $50**. Test modifier ordering, carve-outs, units, ties, dates/facility/locality, missing data and penny rounding.
- Benchmark tests: commercial 119% flagged, 120% not flagged; 99% Below Medicare; Medicare Advantage 99% flagged/100% not; Medicaid excluded; practice benchmark edits enforced.
- Verify role/tenant isolation, audited masked exports, held-report visibility, immutable published results and contract version retention.
- Live tests only on Summit TEST with generated synthetic records and cleanup; never run a whole-practice historical audit that includes existing data. Prefer isolated transaction-scoped fixture calculations. Report immutable synthetic audit entries left by required logging.
- Record changed files, every applied live migration and exact source SQL, secrets, tests/results and limitations. Name genuine session/reference blockers instead of claiming an unverified pass.
