# Clarify underpayment columns without changing amounts

## Confirmed calculations (read-only)
The installed engine compares **expected allowed minus actual allowed**, not expected allowed minus paid.

| CPT | Paid | Actual allowed | Expected allowed | Variance |
|---|---:|---:|---:|---:|
| 99205 | $176.00 | $220.00 | $236.81 | $16.81 |
| 99215 | $144.00 | $180.00 | $192.39 | $12.39 |

These are distinct numeric combinations verified in Summit findings/claim lines without patient identifiers. Appendix B currently rounds to whole dollars, so they appear as $176 / $237 / $17 and $144 / $192 / $12. The exact source values already reconcile:236.81−220.00=16.81 and192.39−180.00=12.39. Rounded displays reconcile here too:237−220=17 and192−180=12.

- **Paid:** insurer payment recorded on claim_lines.paid, exposed unchanged by v_audit_lines and report_appeal_list.
- **Actual allowed:** claim_lines.allowed, exposed unchanged by those same sources. 835 ingestion uses B6 allowed when provided; if absent, its existing fallback is paid plus recorded patient responsibility. Do NOT compute it in the report as paid÷0.8; that relationship holds for these examples but is not a general rule.
- **Expected allowed:** the engine's fee-schedule/Medicare amount × units with existing modifier/multiple-procedure rules, then existing applicable contract adjustments. Per-line expected is rounded to2cents and saved as evidence.line_detail.e; report_appeal_list reads that saved value, not a new calculation.
- **Variance in the appendix/CSV:** round(saved expected−current allowed,2), as returned by the existing reviewed report_appeal_list. The engine's period totals and annualized totals use their existing aggregation; do not recompute them from the appendix or top25.
- Export already includes allowed; the PDF omits that field and uses ambiguous Paid/Expected headers. Web engine reports currently show payer/CPT aggregate variances, not a paid-versus-expected line table.

## Proposed presentation after your go
### Appendix B / printed PDF
Change the money headings/order to:
**Paid | Actual allowed | Expected allowed | Variance**
Insert the existing allowed value between paid and expected; all other identifiers and top25 sorting/limit stay unchanged. Use two decimal places for these line-item monetary cells so displayed subtraction is transparent, even when whole-dollar rounding would obscure a cent. This exposes original cents; it changes no source amount, math, total or saved report. Leave other report precision unchanged.

One-line note immediately below the table:
> Variance = expected allowed − actual allowed; Paid is the insurer payment and may exclude patient cost-sharing.

Rebalance the eight-column table and allow header wrapping; retain readable print sizing, no clipping, and the existing full-CSV notice. Missing source values stay “—”/existing unavailable marker, never inferred allowance or zero.

### Web report
- Use those exact terms in the Underpayments section subtitle, aggregate variance labels and “Expected allowance calculations” labels; place the same note below the existing tables. Keep aggregate data/layout otherwise unchanged.
- Where Appendix B is rendered on screen via the shared RCM report renderer, the corrected table and note are identical to print. Do not add a new claim-level web fetch/table merely for this labeling task or widen permissions.
- Do not rewrite stored historical report payloads or alter the unrelated fictional A/R “Paid, not posted” appendix in the public sample.

### Underpayment CSV
Project existing export fields into clearly labeled headers, with money fields adjacent in the same order:Paid,Actual allowed,Expected allowed,Variance. Retain every other exported field and its raw numeric value, full row count, existing ordering, numeric/formula safety and existing filename. Denial CSV remains unchanged.

Add an explicit **Calculation note** text column carrying the same explanation on each row, rather than a non-data footer/preamble that would break normal CSV readers. Header renames are an intentional CSV compatibility change; inform users who import by header. No arithmetic or synthetic allowance is performed during projection.

## Files / technical scope
- src/lib/report-to-rcm.ts: Appendix B existing allowed field, headers/note and localized cent precision.
- src/components/report/Underpayments.tsx: matching terminology and explanatory note, no added data read.
- src/pages/portal/Report.tsx: underpayment-only export projection using existing returned rows; denial export untouched.
- One focused browser-safe export helper only if needed to test the projection directly; existing csvCell/downloadCsv retained.
- Adjacent report/export tests, review result, roadmap and an architecture rule only if a new shared helper is introduced.
- No tables, migrations, grants, RLS, backend/engine/parser changes, new features/flags, secrets, audit reruns, Review queue/report releases, publication or email. Real uploads freshly verified OFF.

## Acceptance after go
- Synthetic concrete examples assert existing source values176/220/236.81/16.81 and144/180/192.39/12.39 are preserved in the export and table; no paid÷0.8 derivation.
- Additional non80%-payment and null-allowance fixture verifies allowance is read, not inferred; rounding-edge fixture verifies line-item cents remain visible. Source row objects/totals unchanged, top25 remains25, CSV keeps all rows and unrelated fields.
- Synthetic web/print/CSV review at390/1024/1440, with permission-safe intercepted data only; inspect every generated PDF page used for QA and CSV output. Existing authenticated export/step-up flow stays intact.
- Run changed tests and full split suite, changed-code lint and preview build-log check. Do not invoke the live export function for testing—it writes an export audit row.

## Before approval
Only read-only investigation and this saved plan/task entry. No application changes, tests run, export/download, SQL, publication or amount changes. Genuine live report-render/export path and historical snapshot consistency remain unverified; source confirms the existing export joins saved expected evidence to current claim-line allowed/paid, which this presentation-only task will preserve.
