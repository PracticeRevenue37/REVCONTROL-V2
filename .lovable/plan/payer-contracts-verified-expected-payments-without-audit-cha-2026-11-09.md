# Payer contracts — verified expected payments without audit changes

## Existing coverage and scope

Reuse the existing versioned payer contracts, uploaded schedules/Medicare basis, modifier and multiple-procedure terms, carve-outs, locality import, line calculation traces, variance dashboard, contract health and masked exports. No second calculator or redesigned screen.

Contractual variance is **expected allowance minus payer allowed amount**, not insurer cash minus expected payment; patient cost-sharing must not create false underpayments. Medicare percentage is an explicit benchmark, not a claim about market prices.

## Build only missing protections

1. Trace every current calculator and underpayment caller. Preserve the existing no-applicable-contract branch exactly; no edits to locked underpayment-engine SQL, other engines, all 13 checks, audit math or published report snapshots. If a fix requires changing that locked path, stop and show the conflict instead of implementing it.
2. Verify contract applicability by practice, payer and service date; schedule/facility/modifier matches, explicit reduction eligibility/exemptions, carve-outs and decimal rounding. Store/reuse immutable line steps with rate source, version, locality, multiplier and rule order.
3. Treat unsupported contract clauses, ambiguous terms, missing service-date locality rates and unverified reference coverage as **Not evaluated**, never expected zero or an invented exact amount. Use validated locality-specific Medicare fees; do not apply GPCI again to a fee already adjusted for locality.
4. Close only proven gaps in the existing report explanation, payer/CPT/month variance grouping, lines-to-appeal worklist and masked/formula-safe payer export. Respect publication gates, role/tenant access, download audit logs and actual appeal eligibility; an underpaid line is not automatically recoverable.
5. Contract health keeps commercial benchmark **120% of Medicare** (existing admin per-practice override), Medicare Advantage **100%**, Medicaid excluded. Show paying-below-contract separately from contract-below-benchmark. No invented market-rate comparisons.
6. Route any heavy recalculation/import through existing bounded queues rather than a screen request. Gate new behavior with a default-OFF Admin product switch and existing contract plan limits. No billing, AI or provider changes.

## Objects and pages

- Reuse `payer_contracts`, `fee_schedules`, `contract_medicare_rates`, `contract_line_calculations`, `contract_benchmarks`, existing report payloads and queues. No new tables by default.
- Expected files: contract schema/service, existing Contracts/LocalityImport and report Underpayments only where evidence/remedies need correction, plus tests and acceptance documentation.
- Preserve colors, fonts, spacing, layouts, global CSS, themes and shared UI exactly. No refresh/polish pass.
- Any database correction requires a fresh backup, **complete proposed SQL and touched objects**, and a separate **go** before application. No existing RLS changes; any new table requires explicit grants, deny-by-default role/tenant policies and SQL isolation-matrix coverage. Plan approval alone does not approve a migration.

## Exact acceptance tests

Save expected answers first, derive fixtures from the unchanged synthetic generator, and use a separate disposable TEST practice—not Summit golden mutations.

| Case                                                                                | Required result                                   |
| ----------------------------------------------------------------------------------- | ------------------------------------------------- |
| Authoritative Blue Cross baseline, no applicable contract                           | **130 underpaid lines / $861.02**                 |
| Equivalent synthetic Blue Cross schedule contract                                   | Same **130 / $861.02**, compared to legacy output |
| Two eligible procedures, bases $200/$100, factors 1/0.5                             | Expected **$200 / $50**                           |
| Modifier-adjusted ranking: bases $150/$100, second line modifier50 ×2, factors1/0.5 | Expected **$75 / $200**                           |
| Missing applicable rate                                                             | Null / **Not evaluated**, not zero                |
| Decimal amount 91.005                                                               | **91.01**                                         |

Add concrete tests for dated contract/locality selection, modifier order and explicit59 exemption, carve-outs, mixed available/unavailable reduction groups, units, facility setting, repeat/idempotent traces, no-contract parity, report/analytics reconciliation and tenant/role boundaries. Existing tests already cover some primitives; extend rather than duplicate them.

Run full local suites, disposable SQL calculator/golden/isolation checks and genuine staging setup → calculation → published evidence → masked export. Check 390/1024/1440 in all themes; unchanged styling diff required.

## Evidence and stop conditions

Historical documentation reports successful 130/$861.02 parity and $200/$50 calculations, but these are **not fresh acceptance results**. Disposable CI/staging and verified official locality coverage are currently unavailable; do not claim complete exact payment for every line without those inputs.

Local fixture/validation work may proceed after approval. Report database/staging checks as NOT RUN when unavailable, with exact pass/fail/skips and changed files/migrations. No switches enabled, production tests, audit rerun or publishing.
