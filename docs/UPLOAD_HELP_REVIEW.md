# Vendor upload help — Draft - steps may vary by version

Prepared 13 November and updated 20 November 2026. These guides are frontend content, not database articles. No uploaded files, settings, mappings, RLS, engines or connection requests were changed. Not published.

## Coverage

ModMed (EMA / PM), Nextech and athenahealth each have four expandable sections beside the matching upload checklist item: 835/payment detail, 837P/charge detail, current A/R aging, and optional denials. Each includes where to look, export settings/columns, date range and common mistakes. Every section displays **Draft - steps may vary by version** and reuses **Connect my system** to open the existing request dialog.

The practice's billing system is the default; users can change it. The same UploadCenter is used in the onboarding wizard. The older generic export block is suppressed for these three systems to avoid contradictory instructions; stored help articles and all other systems remain unchanged.

## Sources and confidence

- **athenahealth, verified navigation:** [Report Library official help](https://help.athenahealth.com/ohelp/Content/Report_Library_PH.htm) establishes Reports → Report Library, Financial/Billing Operations permissions, Report Builder saved reports, Report Inbox for scheduled/offline runs, and department/provider access restrictions. It does not establish one universal raw 835/837 download path or exact report names. Those are explicitly pending review.
- **ModMed, verified capabilities:** [Financial Reporting with Practice Management](https://www.modmed.com/resources/videos/practice-management-financial-reporting) documents Production Summary, charges/payments/adjustments by dimensions, and Claim Status Sorter with denied claims. [Practice Management](https://www.modmed.com/what-we-do/practice-management/) establishes integrated PM billing/reporting. Neither confirms the draft's exact export/download menus. Summary charts are not presented as acceptable service-line exports.
- **Nextech, verified capabilities only:** [Advanced Analytics](https://www.nextech.com/solutions/advanced-analytics) establishes financial/operational reporting. [Reporting overview](https://www.nextech.com/blog/reporting-why-its-essential-for-your-practice) discusses integrated PM reporting. Exact charge/ERA/aging/denial export menus are not publicly verified; the guide uses clearly labelled search terms and administrator/clearinghouse fallbacks.
- Secondary background: [ModMed ERA overview](https://www.volari.ai/era-export/modmed) and [athenahealth ERA overview](https://www.volari.ai/era-export/athenahealth). These are third-party explanations, not authority for exact vendor menu paths.
- Data requirements and date ranges come from the existing REVLENS checklist and parser contracts, not from third-party sites: last 12 months/minimum 6, matching claim/payment coverage, current A/R snapshot, optional denial supplement. No audit rule or date gate was changed.

## Review still required

Have someone who uses each system walk through its four rows. For every row, record the **product/module and version or release**, the **minimum role and permissions** to open, run and export the report (including location, department or provider access), and the **exact menu, report, filter and button labels** they see. Record unavailable paths and the working fallback rather than assuming an option exists. Keep the draft label until that system's review is complete.

| System | Section | Menu steps to confirm |
| --- | --- | --- |
| ModMed (EMA / PM) | Payments | PM Billing → ERA/remittance workspace → check-date, payer and location filters → original 835 download; otherwise PM Financial Reporting → payment/adjustment detail → CSV/Excel export, or access through RCM/BOOST or the clearinghouse. |
| ModMed (EMA / PM) | Claims | PM Financial Reporting → service-line charge detail (not Production Summary) → service-date filter → CSV/Excel export; separately check Claims Archive → submitted professional batches → original 837P download. |
| ModMed (EMA / PM) | A/R aging | PM Financial Reporting → insurance aging → as-of date → payer grouping → export with bucket labels. |
| ModMed (EMA / PM) | Denials | Claim Status Sorter → denied claims → denial-date filter → historical service-line export; confirm whether resolved denials appear or a separate report is needed. |
| Nextech | Payments | PM Billing → ERA/remittance → check-date filter → original 835 download; otherwise PM Reports → payment/adjustment detail → service-line export, or access through the clearinghouse. |
| Nextech | Claims | PM Reports/Analytics → charge detail or charges by service date → service-date filter → CSV/Excel export; separately check Claims Archive → submitted professional batches → original 837P download. |
| Nextech | A/R aging | PM Financial Reports → insurance aged receivables → as-of date → payer grouping → export with bucket labels. |
| Nextech | Denials | Denial or claim-status report/worklist → denial-date filter → historical service-line export; verify whether it only shows open items. |
| athenahealth | Payments | Reports → Report Library → Financial or Billing Operations → exact payment-detail report → check-date filter → CSV/Excel download; separately locate the original 835 download, if available. |
| athenahealth | Claims | Reports → Report Library → Financial, Billing Operations or saved Report Builder report → exact service-line charge report → service-date filter → CSV/Excel download; separately locate the original outbound 837P download, if available. |
| athenahealth | A/R aging | Reports → Report Library → Financial → payer-aging report → as-of date and payer grouping → download; for offline runs, Report Inbox → completed report → download. |
| athenahealth | Denials | Reports → Report Library → Billing Operations or saved report → historical denial detail → denial-date filter → service-line export; confirm whether resolved cases appear or only an open worklist is available. |

Compare the columns and date filters against synthetic exports only. Confirm whether paper remittances are excluded, whether all relevant locations are included, and whether the export truncates rows. Use no patient data in screenshots, exports or review notes.

## Verification

- 4 focused tests passed, 0 failed: matching report alternatives, 12/6-month values, current A/R and optional denial status, all vendor/report combinations. Full offline suite: 1,229 passed, 19 skipped, 0 failed.
- In the synthetic Upload Center preview, all 12 sections displayed the draft label and opened and closed by keyboard at 390, 1024 and 1440 px in Light, Dark and System (both light and dark device settings). Each section's connection dialog opened and canceled without sending a request. No horizontal overflow or runtime errors were observed.
- Screenshots show the REVLENS upload checklist and draft articles, not the vendors' private applications. Mobile and desktop fixtures contain no patient rows.
- Current real-upload switch read-only check: OFF. Database writes, real uploads, emails, AI calls and publication: none.
- Files updated on 20 November: `src/data/uploadHelp.ts`, `src/components/upload/DraftExportHelp.tsx` and this review. No tables, SQL or secrets added.