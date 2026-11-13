# Vendor upload help — Draft, pending review

Prepared 13 November 2026. These guides are frontend content, not database articles. No uploaded files, settings, mappings, RLS, engines or connection requests were changed. Not published.

## Coverage

ModMed (EMA / PM), Nextech and athenahealth each have four expandable sections beside the matching upload checklist item: 835/payment detail, 837P/charge detail, current A/R aging, and optional denials. Each includes where to look, export settings/columns, date range and common mistakes. Every section displays **Draft, pending review** and reuses **Connect my system** to open the existing request dialog.

The practice's billing system is the default; users can change it. The same UploadCenter is used in the onboarding wizard. The older generic export block is suppressed for these three systems to avoid contradictory instructions; stored help articles and all other systems remain unchanged.

## Sources and confidence

- **athenahealth, verified navigation:** [Report Library official help](https://help.athenahealth.com/ohelp/Content/Report_Library_PH.htm) establishes Reports → Report Library, Financial/Billing Operations permissions, Report Builder saved reports, Report Inbox for scheduled/offline runs, and department/provider access restrictions. It does not establish one universal raw 835/837 download path or exact report names. Those are explicitly pending review.
- **ModMed, verified capabilities:** [Financial Reporting with Practice Management](https://www.modmed.com/resources/videos/practice-management-financial-reporting) documents Production Summary, charges/payments/adjustments by dimensions, and Claim Status Sorter with denied claims. [Practice Management](https://www.modmed.com/what-we-do/practice-management/) establishes integrated PM billing/reporting. Neither confirms the draft's exact export/download menus. Summary charts are not presented as acceptable service-line exports.
- **Nextech, verified capabilities only:** [Advanced Analytics](https://www.nextech.com/solutions/advanced-analytics) establishes financial/operational reporting. [Reporting overview](https://www.nextech.com/blog/reporting-why-its-essential-for-your-practice) discusses integrated PM reporting. Exact charge/ERA/aging/denial export menus are not publicly verified; the guide uses clearly labelled search terms and administrator/clearinghouse fallbacks.
- Secondary background: [ModMed ERA overview](https://www.volari.ai/era-export/modmed) and [athenahealth ERA overview](https://www.volari.ai/era-export/athenahealth). These are third-party explanations, not authority for exact vendor menu paths.
- Data requirements and date ranges come from the existing REVLENS checklist and parser contracts, not from third-party sites: last 12 months/minimum 6, matching claim/payment coverage, current A/R snapshot, optional denial supplement. No audit rule or date gate was changed.

## Review still required

1. Obtain confirmation for the specific vendor product/version, required user permissions, exact detail-report name, export options and original 835/837 availability.
2. Review the four column sets against actual synthetic vendor exports; confirm historical/resolved denial availability and A/R bucket definitions.
3. Confirm handling of electronic versus paper remittances, multiple locations, restricted departments/providers and report truncation limits.
4. Capture genuine vendor screens only from an authorized synthetic account, with no patient information. No vendor screenshots were generated or fabricated.

## Verification

- 4 focused tests passed, 0 failed: matching report alternatives, 12/6-month values, current A/R and optional denial status, all vendor/report combinations. Full suite not run.
- Synthetic intercepted portal checks: 9 system/width combinations (three vendors × 390/1024/1440), no horizontal overflow or runtime errors; 3 connection-dialog openings without submitting a request.
- Screenshots show the REVLENS upload checklist and draft articles, not the vendors' private applications. Mobile and desktop fixtures contain no patient rows.
- Current real-upload switch read-only check: OFF. Database writes, real uploads, emails, AI calls and publication: none.
- Files: `src/data/uploadHelp.ts`, `src/components/upload/{DraftExportHelp.tsx,UploadCenter.tsx,AGENTS.md}`, `tests/upload-help.test.ts`, this review and `roadmap.md`. No tables, SQL or secrets added.