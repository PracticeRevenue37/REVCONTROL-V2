# Payer contracts — implementation and verification

Versioned contracts record effective dates, uploaded schedules or Medicare percentage, locality, explicit modifier factors, eligible multiple-procedure groups and carve-outs. Contractual variance is expected allowance minus payer allowed amount, not payer cash or patient cost-sharing. Missing rates are Not evaluated, never zero.

The no-applicable-contract branch retains the saved legacy underpayment calculation. Other audit engines are unchanged. Published reports retain their saved payload; new calculations run only during a new audit/rerun. Contract health uses Medicare as the declared benchmark, not an invented market price: commercial default 120% (admin-editable), below 100% Below Medicare; Medicare Advantage 100%; Medicaid excluded.

## Changed files

- `src/lib/contracts/schema.ts`, `src/backend/fns/contracts.server.ts`: validation, authenticated service, schedule/locality import and audited masked export.
- `src/components/contracts/{Contracts,LocalityImport}.tsx`, practice/admin Contracts pages and route wrappers: setup, variance, health and reference import.
- Service registry/security guard, `src/lib/api.ts`, portal/admin navigation and Admin Reference: registration and identity confirmation.
- `src/types.ts`, `src/components/report/Underpayments.tsx`: optional per-line evidence.
- `tests/contracts*.test.ts`, `tests/sql/contracts_policy.sql`, `tools/ci_db_tests.sh`: validation, access and SQL assertions.
- Backend architectural rules and roadmap updated. SQL-managed schema is intentional; no ORM model definitions added.

## Live migrations and exact SQL

Already applied once; **do not run them again**. Exact applied SQL is in these source mirrors:

| Applied Drizzle number | Source SQL file                                                                |
| ---------------------- | ------------------------------------------------------------------------------ |
| 0059                   | `supabase-source/migrations/0061_payer_contract_storage.sql`                   |
| 0060                   | `supabase-source/migrations/0062_payer_contract_calculator.sql`                |
| 0061                   | `supabase-source/migrations/0063_contract_underpayment_integration.sql`        |
| 0062                   | `supabase-source/migrations/0064_contract_access_and_analytics.sql`            |
| 0063                   | `supabase-source/migrations/0065_contract_validation_and_locality_rates.sql`   |
| 0064                   | `supabase-source/migrations/0066_contract_validation_alias_fix.sql`            |
| 0065                   | `supabase-source/migrations/0067_contract_validation_consistency.sql`          |
| 0066                   | `supabase-source/migrations/0068_contract_reference_and_trace_consistency.sql` |
| 0067                   | `supabase-source/migrations/0069_contract_calculation_completeness.sql`        |
| 0068                   | `supabase-source/migrations/0070_contract_modifier_adjusted_ranking.sql`       |

Every new public table has explicit grants and RLS. Practice reads are scoped to their organization, report figures additionally to publication; assigned coder/admin access follows shared verified-session authorization; sales and anonymous access denied. Writes and exports retain server role/tenant checks and step-up requirements. No new secrets required.

## Results

- Summit TEST synthetic fixture earlier reproduced Blue Cross 130 underpaid lines and $861.02 with and without new contract; matched saved legacy output. Synthetic fixture rows cleaned.
- Service-only pure-input checks after final ranking correction: two procedures $200/$50; modifier-adjusted ranking $75/$200; missing rate null/Not evaluated. No practice records touched.
- 26 focused validation/access/CSV/scrubber regressions passed; contract-only rerun 12 passed.
- Mocked session browser journey at 390/1024/1440: draft editor, step-up save/readback, masked CSV export and health status pass; no horizontal overflow. This is not authentic signed-in verification.
- Preview compilation reports build OK. Local SQL runner cannot assume service role; service API checks passed instead. Full disposable SQL/CI suite not run.

## Remaining risks

Only locality `00` reference coverage was known; official validated locality data has not been imported. Admin import accepts normalized CMS rates with source/version, but a source URL alone does not establish provenance. Missing locality rates remain unavailable. Full authenticated role flows, official import, end-to-end PDF evidence and manual WCAG audit are unverified. No publish performed.
