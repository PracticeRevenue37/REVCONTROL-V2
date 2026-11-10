# Fully synthetic hearing sample report

- Replace the current sample content with a newly generated, fixed-seed fictional hearing-practice dataset while preserving all 23 pages, sections, and visual design.
- Derive appendix rows, payer mix, dates, charges, A/R, findings, percentages, totals, and narrative figures from one synthetic source so every displayed number reconciles.
- Keep real plan rules unchanged, including the BCBS FEP $2,500 hearing-aid benefit cap every five years.
- Use a clearly fictional practice identity and limit sample contact details to support@ucontrolbilling.com and ucontrolbilling.com.
- Add focused consistency/privacy tests, then check the sample report on desktop and 390px mobile for errors and horizontal overflow.

## Technical details

- Keep the work entirely in sample-data and presentation/test code; do not touch audit engines, calculations, database code, or `supabase-source/`.
- Use deterministic generation so the sample is reproducible but independent of any previous client report.
