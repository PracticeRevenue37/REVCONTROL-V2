# Current legal wording for counsel — 13 November 2026

Read-only wording export for REVLENS by UControl Billing. No legal text, app code, database records, settings or reports were changed. The only created file is this document.

## Scope and verification

- Terms and Privacy wording below is copied verbatim from the current app source. Both published pages returned HTTP 200 and every exported heading/body string was also found in the published page on 13 November 2026.
- Both legal pages currently display **“Draft — final text pending legal review.”** That notice is reproduced, not removed or treated as counsel approval.
- Report disclaimer and fixed finding-title wording were checked against installed database function definitions using read-only metadata queries. No patient findings, chart notes, names, account numbers or encounter records were exported.
- The report disclaimer is stored in each report payload. Historical report wording can differ; no individual current/historical report payload was accessed. Fixed templates below are not proof that every retained report has identical wording.
- Braced values such as `{billed_code}` identify dynamic slots in existing wording; no clinical example, number or replacement text has been invented.

## 1. Terms of Service

**Where it appears:** Public `/terms` page: https://rcm-audit.lovable.app/terms. Linked from the public footer and the signup Terms/Privacy agreement checkbox.

**Sources:** `src/pages/public/Legal.tsx`; `src/routes/_public.terms.tsx`; support address from `src/lib/constants.ts`. Links: `src/components/layout/PublicLayout.tsx` and `src/pages/public/SignupForm.tsx`.

**Visible notice (verbatim):** Draft — final text pending legal review.

### The service

A web platform that screens a practice's billing data and produces an audit report with estimated opportunities and risks.

### Free audit

The Tier 1 audit is provided free of charge. Paid services are offered separately and only with your agreement.

### No guarantee of results

Findings are screening results based on the data you provide. Dollar amounts are estimates, not a determination of overpayment, fraud or legal liability. Consult qualified healthcare counsel before acting on potential overpayment findings.

### Acceptable use

Upload only data your practice is allowed to share with a business associate. Do not attempt to access other practices' data or interfere with the service.

### Limitation of liability

To the extent allowed by law, the service is provided as-is and our liability is limited to the amount you paid for the service in the prior 12 months.

### Contact

Questions: support@ucontrolbilling.com

## 2. Privacy Policy

**Where it appears:** Public `/privacy` page: https://rcm-audit.lovable.app/privacy. Linked from the public footer and the signup Terms/Privacy agreement checkbox.

**Sources:** `src/pages/public/Legal.tsx`; `src/routes/_public.privacy.tsx`; support address from `src/lib/constants.ts`. Links: `src/components/layout/PublicLayout.tsx` and `src/pages/public/SignupForm.tsx`.

**Visible notice (verbatim):** Draft — final text pending legal review.

### What we collect

Business contact details you give us (name, email, phone, practice information), billing reports and chart notes you upload, and basic usage data on our marketing pages if you accept cookies.

### How we use it

To run your audit, deliver your report, contact you about your audit if you gave consent, and improve the service. We never sell personal information.

### Protected health information

PHI in your uploads is handled under the Business Associate Agreement you sign, only to perform the audit, with encryption, access controls and audit logging.

### Retention and deletion

Raw uploads and chart notes from practices that do not become clients are deleted 90 days after the report is delivered. Aggregate report data may be kept. You can request deletion at any time.

### Contact

Questions about privacy: support@ucontrolbilling.com

## 3. Report disclaimer

### Main audit report disclaimer — verbatim

> This report is based on a limited screening sample and data provided by the practice. Findings identify potential areas of risk and opportunity and are not a determination of overpayment, fraud, or legal liability. Dollar amounts are estimates. Practices with potential overpayment findings should consult qualified healthcare counsel before taking action.

**Where it appears:** Practice audit report `/app/audits/{runId}/report`, and admin report `/admin/audits/{runId}/report`. In the standard web report it appears in the Summary as **“Disclaimer.”** In the shared RCM web/print report it appears as **“Disclaimer”** in **Our approach / How we work with you**. The print/PDF copy uses the same payload wording; it is not a separate disclaimer text.

**Sources:** Installed `public.build_report_payload(uuid)`; matching source `supabase-source/migrations/0008_0011b_audit_pipeline.sql`; `src/components/report/Summary.tsx` (`Disclaimer`); `src/lib/report-to-rcm.ts` (`p.disclaimer`); `src/components/report-rcm/RcmPrintCopy.tsx`; report page `src/pages/portal/Report.tsx`.

**Important placement distinction:** The standard report renders the payload disclaimer. Stored `rcm_ar_audit` documents render their stored blocks directly; they are not silently rebuilt with today's disclaimer. This export does not certify individual saved report contents.

### Public sample report disclaimer — verbatim

**Visible heading:** Sample only

> This report contains fictional data and does not represent a real practice, patient, payer determination, or recovery guarantee.

**Where it appears:** Public hearing-care sample at `/sample-report` and `/sample-report/hearing`, in **Our approach / How REVLENS would take this on**; also its print copy. The dermatology sample URL redirects to the main sample.

**Sources:** `src/data/demoHearingReport.ts`; `src/pages/public/SampleReport.tsx`; public sample route wrappers.

## 4. Overcoding-finding wording and surrounding qualifications

### A. Tier 1 high E/M distribution screening flag

**Title template:**

> {provider_name} bills high {patient_type}-patient E/M levels more than peers (screening)

**Detail template:**

> {share_pct}% of {patient_type}-patient visits are {top_code_1}/{top_code_2} vs a {benchmark_pct}% benchmark. This is a screening flag, not a coding error; a chart review is needed.

**Where it appears:** Audit report findings and E/M distribution/coding section when that screening finding exists. Stored direction is `overcode`; this flag's dollar impact is zero. Provider and numeric slots come from the audit data, not this export.

**Sources:** Installed `public.engine_em_distribution(uuid)` and `supabase-source/migrations/0007_0011a_audit_pipeline.sql`; rendered by `src/components/report/FindingsList.tsx` and the shared report mapping.

**Additional coding-section notice — verbatim:**

> These are screening patterns, not coding errors. Coding accuracy needs the documentation audit (Tier 2).

**Where it appears:** Standard report coding/E/M distribution section. Source: `src/components/report/Coding.tsx`.

### B. Tier 2 E/M chart-review findings

**Unsupported billed E/M title:**

> E/M {billed_code} not supported by the note

**Billed-versus-supported title:**

> E/M billed {billed_code}, documentation supports {supported_code}

When a supported code is absent, the existing title fallback is **“a different level”**. The second title is shared by overcoding and undercoding variance cases; it is not an overcoding-only title.

**Detail wording:** There is no single fixed paragraph. The detail is the stored chart-review `em_review.rationale`, potentially edited through coder QA. This export deliberately does not retrieve encounter-specific rationale or evidence quotes.

### C. Tier 2 procedure chart-review findings

**Unsupported billed procedure title:**

> Procedure {billed_cpt} not supported by the note

**Billed-versus-supported procedure title:**

> Procedure billed {billed_cpt} x{billed_units}, supported {supported_cpt} x{supported_units}

Existing title fallbacks are `1` for missing billed units and `-` for missing supported CPT/units. The second title is shared by overcoding and undercoding variance cases.

**Detail wording:** Stored `procedure_review.rationale`, potentially edited through coder QA; no case-specific rationale is exported.

### D. Unsupported modifier finding

**Title template:**

> Modifier {modifier} on {cpt} not supported

**Detail wording:** Stored modifier-review `reason`, potentially edited through coder QA; no case-specific reason is exported. Its stored direction is `overcode`.

**Where B–D appear:** Staff encounter QA `/admin/qa/{encounterId}`, and report findings/compliance sections after the applicable report publication and QA gates. Practice report `/app/audits/{runId}/report`; admin report `/admin/audits/{runId}/report`. Shared RCM report converts relevant findings into severity/title callouts with stored detail; standard findings show title and detail directly.

**Sources for B–D:** Installed `public.create_chart_findings(uuid,uuid)`; `supabase-source/migrations/0009_0012a_tier2.sql`; QA edits in `supabase-source/migrations/0010_0012b_tier2.sql` and `src/pages/admin/QaReview.tsx`; `src/components/report/FindingsList.tsx`; `src/lib/report-to-rcm.ts`.

### E. Overcoding exposure qualification and labels

**Tier 2 payload qualification — verbatim:**

> Potential exposure identified by screening. This is not an overpayment determination.

**Where it appears:** Standard Tier 2 report provider-scorecard exposure summary, following the projected range, when the payload includes that block. Present in installed `public.tier2_payload(uuid)` and source `supabase-source/migrations/0010_0012b_tier2.sql`.

**Visible labels/templates:**

- `Overcoding exposure in the sample`
- `Projected range {low_amount} to {high_amount}. {overcoding_label}`
- `Overcoded` (provider scorecard metric)
- `Overcode` (comparison/table label and staff variance choice)

**Sources:** `src/components/report/Scorecards.tsx`; `src/components/report/Comparison.tsx`; `src/lib/report-to-rcm.ts`; `src/pages/admin/QaReview.tsx`.

**Placement limitation:** The shared RCM mapping includes provider overcode percentages and compliance findings but does not reproduce the standard scorecard's entire overcoding-exposure block. The main disclaimer remains separately mapped as described above. No missing text was added to any report.

## Counsel handoff notes — not proposed replacement wording

1. Terms and Privacy are visibly drafts. This document makes no representation that they are finalized or legally sufficient.
2. Privacy currently promises deletion 90 days after delivery for practices that do not become clients. Existing retention/purge work is held pending separate financial/PHI lifecycle review; the exported promise is unchanged and should be reviewed against actual operations before launch.
3. Terms limit liability to fees paid in the previous 12 months. The separate signed BAA has its own liability provisions; the BAA is outside this requested export and should be reconciled by counsel, not rewritten here.
4. Tier 1 distribution flags expressly say they are not coding errors. Tier 2 titles use stronger “not supported” / “documentation supports” language, with a separate screening/non-overpayment qualification. Counsel can assess whether placement and wording sufficiently explain the distinction.
5. Dynamic finding rationales can vary or be QA-edited. No patient-level examples or legal conclusions were exported. Counsel-specific sample findings, if later needed, should use separately approved synthetic examples.

## Export boundary

Created only `docs/legal/for-counsel-2026-11-13.md`. No app/legal wording changes, SQL execution, settings changes, email sends, AI calls or publication. No automated tests were run because this was a read-only wording export; public-page text parity and installed fixed-template metadata were checked. No individual report or encounter text was inspected.
