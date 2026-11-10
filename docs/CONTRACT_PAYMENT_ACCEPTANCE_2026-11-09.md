# Contract payment safeguards — 9 November 2026

## Approved scope and implemented correction

Reuse current payer contracts/calculator/analytics. Real uploads read OFF. The parser previously converted an empty CSV rate to zero through Number(''); now blank/whitespace rates are rejected with RATE_REQUIRED. An explicitly documented numeric zero remains valid. This prevents an invented allowance at intake without changing any calculation rules.

Files changed: `src/backend/fns/contracts.server.ts`, `tests/contracts.test.ts`, `docs/contract_payment_expected.json`, this document, `roadmap.md` and approved plan. No migration, reference import, contract activation, audit run, engine SQL/math, existing RLS, switch or publication changes. No theme/global CSS/shared-component changes.

## Full local suites

| Suite                                        |  Passed | Skipped | Failed |
| -------------------------------------------- | ------: | ------: | -----: |
| Vitest (102 files)                           |     605 |       4 |      0 |
| Bun parsers/client guard/golden declarations |       6 |       5 |      0 |
| Python safety                                |       6 |       0 |      0 |
| Standalone Node bridge                       |       6 |       0 |      0 |
| Total                                        | **623** |   **9** |  **0** |

New tests prove blank rates rejected and explicit zero accepted through the actual contract CSV parser. They do not prove SQL expected payments. Expected answers saved: no-contract/equivalent Blue Cross 130/$861.02, two procedures $200/$50, modifier-adjusted ranking $75/$200, missing rate null, rounding91.005→91.01.

## Remaining gaps and required approval

- Current source/reference import accepts supplied CMS URL/rates without artifact hash/coverage verification. Actual official locality completeness is not established. Do not claim exact amounts without verified applicable rates; never apply GPCI twice.
- Dashboard details are capped at 500 while aggregates include all lines; existing export uses that array. Complete bounded export requires authorized pagination rather than pretending the dashboard array is complete.
- Unsupported/ambiguous reimbursement terms and rate applicability need explicit assessment, not assumed universality. Modifier50/51/59 meanings are contract-specific.
- Lines flagged for contract variance are review candidates, not automatically eligible for the denial-only appeal workflow; do not fabricate a denial or payment proof.
- Source completeness patch records some contract-only lines with flagged=false; changing resulting engine behavior is locked and must not be silently fixed.
- Heavy import/calculation queue and new default-OFF behavior gate remain pending; installed function definitions and full provenance/export/SQL assessment need verified isolated target.

Database work requires a fresh backup, complete proposed SQL/touched objects and separate go. A later approved preparation produced only the independent numeric paged-export proposal in `docs/contract-safeguards-proposed.sql`; full review/backup/conflicts in `docs/CONTRACT_SAFEGUARDS_SQL_REVIEW_2026-11-09.md`. No migration is ready/applied; provenance/queue/assessment stop at locked-path integration conflicts. Existing audit engine/no-contract branch and RLS remain unchanged.

Disposable CI/staging is unavailable here. Fresh Blue Cross parity, two-procedure SQL, golden/isolation, genuine signed-in setup/report/export and locality verification NOT RUN. Historical PAYER_CONTRACTS.md results are not fresh acceptance. No shared Summit or live mutation substitute; no new secrets requested.
