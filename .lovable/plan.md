# Tier 1 and Tier 2 report PDFs

## What the read-only check found

Summit’s published Tier 2 version 1 stores **$12,914.02** as both the headline and the illustrative annual undercoding projection. The **$173.35** is the missed revenue found in the sample used for that projection. Both are saved as cover breakdown entries, and the cover helper rounds each and adds them: **$12,914 + $173 = $13,087**. The summary and recovery table show the annual projection alone.

**For approval:** show the stored annual headline, **$12,914**, everywhere the Tier 2 report shows a headline. Keep **$173.35** separately labelled as the sample amount. Do not change the estimate calculation, Tier 1 totals, or any saved report.

## Preview changes

- **Tier 1 and Tier 2 Download PDF:** restyle the existing download with the web report’s black header, orange REVLENS branding and figures, portal fonts, and white cards with warm-grey borders. Hide portal controls and the portal test banner; show one “Test data - not a real practice” line for a verified test practice. Let sections flow, keep headings with their first content, and prevent split table rows.
- **Tier 2 web report and PDF:** share the estimate, coding accuracy, encounters reviewed and documentation risk figures. Replace generic scope with the documented sampling, AI review and coder QA; say “certified coder” only if the reviewer’s credential is recorded and verified. Leave that claim out otherwise. Omit empty Tier 1 sections from Tier 2 and keep recommendations specific to the documentation findings.
- **Tier 2 findings:** group by a verified visit identifier and keep distinct clinical findings under one visit entry. Show a repeated dollar impact only once when both findings refer to the same billable item; don’t change stored impacts or totals. Use the requested natural wording where the reviewed evidence supports it. The saved report findings don’t contain a visit identifier. Reuse only an existing authorized, version-matched source if one is available; don’t guess from equal dollar amounts or silently use current findings for an old report. If the PDF lacks that data, report the gap before proposing any data changes.

## Verification and boundaries

- **Pages:** the existing practice audit report and its Download PDF output for both tiers. Compare Summit’s 6 Nov Tier 1 and 17 Nov Tier 2, both published version 1. After approval, test the existing Download PDF button only, inspect every exported page and show side-by-side web/PDF screenshots. Check the web report at 390, 1024 and 1440 px in light, dark and system themes. A signed-in preview session is required for the actual Summit screenshots; synthetic checks are not a substitute.
- **Automated checks:** cover/summary agreement, Tier 1 totals unchanged, Tier 2 section visibility and wording, verified visit/charge grouping, credential fallback, and pagination. Run the full suite.
- **Tables added: none.** No SQL, secret, switch, report version, republish, or site publish. Keep the existing Download PDF path; the optional server PDF bundle is not installed and will not be enabled or replaced under this plan. No new service receives report data.
