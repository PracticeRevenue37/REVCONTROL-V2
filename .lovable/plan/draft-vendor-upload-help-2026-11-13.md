# Draft vendor upload help

## Content
- Write one guide each for **ModMed (EMA / PM)**, **Nextech** and **athenahealth**, organized into four export sections: 835/payment detail, 837P/charge detail, A/R aging and denial report.
- Each section includes where to look, required export columns/settings, date range and common mistakes. Use the existing checklist requirements: last 12 months (minimum 6) for payments/claims, matching periods, and a current A/R snapshot. Denial report remains optional and does not replace required data readiness.
- Mark every guide **“Draft, pending review”**. Menu names vary by product/version and permissions; distinguish verified vendor documentation from suggested report search terms. Do not present unverified menu paths as confirmed instructions. If original 835/837 downloads are unavailable, explain requesting them from the practice's clearinghouse or vendor/billing support; do not promise a connection already exists.
- Keep sources and outstanding vendor-review questions in a short review document. Do not fabricate vendor screenshots or imply access to their private software.

## Upload checklist
- Reuse the existing billing-system selector, with the practice's saved system as default. Show the matching vendor section directly beside each relevant checklist row, including the optional denial row.
- Use expandable help to keep the checklist scannable and keyboard accessible. Include **Connect my system** beside the help and have it open the existing request dialog; preserve its current choices, permissions and submission behavior.
- Make the same help available where the checklist appears inside the onboarding wizard. Avoid conflicting duplicate instructions in the existing export-help section.

## Scope and technical details
- Frontend/content changes only: existing `src/data/pmGuides.ts`, upload-help presentation and `src/components/upload/UploadCenter.tsx`; add a focused content module/component only if needed.
- **Tables added: none. Database changes: none.** Do not edit existing `help_articles` rows, uploads, mappings, audit SQL, math, RLS, flags, themes or homepage. Existing published/custom help must not silently remove the requested draft label.
- Check the real-upload switch before approved implementation as required; if ON, stop. No real upload, connection request, customer email or publication.

## Verification and screenshots
- Add focused tests for vendor/report matching and date/required-versus-optional rules; run those tests.
- Check the actual checklist and expanded help with synthetic intercepted portal data at 390, 1024 and 1440 px, including focus and connection-dialog opening without submission.
- Show screenshots of **our upload checklist and draft guides**, not invented ModMed/Nextech/athenahealth screens. Save screenshots as user-visible attachments and explain that authenticated vendor menu validation remains pending.
- Report changed files, focused test results and remaining review limitations; do not claim vendor export steps have been tested inside those products.