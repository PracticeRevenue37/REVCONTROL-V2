# RevControl report disclaimer

**Draft for counsel review** · 20 November 2026. Proposed wording only; no existing report, Terms, Privacy, BAA, saved report payload or signed PDF was rewritten.

## Proposed text

RevControl by UControl Billing provides billing and documentation screening based on the records, reporting period, reference data and applicable configurations used for this report. Findings are potential opportunities or risks for professional review, not a payer adjudication, a determination of fraud or legal liability, or a guarantee of reimbursement or recovery.

Dollar figures are rule/data-derived estimates unless expressly identified as verified payments. Underpayment variance compares recorded allowance with expected allowance; it is not necessarily the difference between cash paid and an expected payment. Annualized estimates extrapolate the stated period and must not be added to period figures as if both were realized cash. A recovery status is not proof of payment without the report's stated payment evidence.

Tier 2 documentation findings require coder review against the relevant visit evidence. AI-supported screening can be incomplete or incorrect and is not independent legal, clinical or reimbursement advice. Missing records, payer terms, effective dates, locality configuration, coding rules and later corrections may affect interpretation. Do not submit an appeal or change a claim solely on an unverified screening result.

Consult qualified coding, compliance, reimbursement and healthcare counsel as appropriate, especially before acting on potential overpayments, exclusions, filing deadlines or disclosure obligations. The practice remains responsible for record accuracy, authorization and final decisions. Contact info@revcontrolai.com for ordinary report questions without sending patient information through email.

## Counsel decisions and unchanged legal inventory

Review the contracting entity, scope/liability, estimate/annualization descriptions, allowance-versus-cash distinction, professional-review duties and statement that only documented payment evidence establishes recovered money. Confirm wording fits both free and paid plans and does not overstate AI/de-identification or HIPAA assurance.

Existing texts preserved for counsel:

- Current and historical BAA prose: `src/data/baa.ts`, `src/data/baa/2026-11-10.ts` and recorded agreement versions/accepted signatures.
- Terms of Service and Privacy Policy: `src/pages/public/Legal.tsx`; their current legal contact remains `support@ucontrolbilling.com`, intentionally not switched with the operational support address.
- BAA correspondence/signature furniture and stored signed PDFs remain unchanged, including the older legal support contact.
- Current report disclaimer in `src/lib/report-to-rcm.ts` and sample report disclaimer blocks in `src/data/demoHearingReport.ts`; any saved/published report disclaimer or immutable historical artifact.

Counsel approval and a separately approved wording change are required before deploying this draft or replacing historical evidence.