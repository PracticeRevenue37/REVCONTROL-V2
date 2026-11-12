# Underpayment column clarity — 12 November 2026

Approved presentation-only change completed. No amount, audit math, SQL, database, engine/parser, flag, permission, saved payload, publication, audit run, Review queue/report action or email changed. Real uploads verified OFF before work.

## Exact source calculations
Read-only installed engine/report export verified allowance basis. Numeric Summit combinations without patient identifiers:
99205:paid176.00;actual allowed220.00;expected allowed236.81;variance16.81.
99215:paid144.00;actual allowed180.00;expected allowed192.39;variance12.39.
Expected is the engine's saved rounded per-line allowance after fee-schedule/Medicare/contract/MPPR logic. Appendix/export variance is existing round(saved expected−claim-line allowed,2). Paid and allowed are separate recorded claim-line fields; 835 B6 allowance or existing fallback paid+patient responsibility. No report paid÷0.8 inference. Existing totals/annualization remain unchanged.

## Presentation
Appendix B reads existing allowed between paid and expected; line-item monetary cells show original cents. Note follows table:Variance = expected allowed − actual allowed; Paid is the insurer payment and may exclude patient cost-sharing. Top25/source sorting unchanged.
Web summary terminology now says Expected allowed / Allowed variance, same note; no new claim-level fetch/table. Shared screen/print Appendix inherits the correction. Unrelated fictional A/R sample untouched.
Underpayment CSV projects only money headers into Paid,Actual allowed,Expected allowed,Variance plus Calculation note; every other field/full row count/order/raw number retained. Denial CSV unchanged. Header-based integrations must adapt to renamed money columns and new note column. Existing formula-safe CSV and protected export source unchanged.

## Files
src/lib/underpayment-presentation.ts;src/lib/report-to-rcm.ts;src/components/report/Underpayments.tsx;src/pages/portal/Report.tsx;tests/underpayment-presentation.test.ts;AGENTS.md;roadmap.md;this review.

## Verification
Full Vitest1049PASS/14SKIP/0FAIL;Bun6PASS/5SKIP/0FAIL;total1055PASS/19SKIP/0FAIL. Focused7PASS includes top25 source immutability, exact cited values/non80% allowance/nulls/rounding/full export rows. Changed-code lint clean; preview build log16:28:47UTC buildOK; no manual build/typecheck.
Six synthetic390/1024/1440 light/dark renderer reviews and CSV download checks passed with exact values/no page overflow/errors. Browser imports initially used obsolete Vite paths, corrected QA script to installed preview modules; app dependencies unchanged.
PDF skill QA rendered every page. First QA PDF included unrelated Appeals host and synthetic2/1 footer from isolated page-number fixture; removed host and corrected fixture counter only, rerendered one clean25-row appendix page, inspected without clipping/overlap or missing note. Existing auto-layout fit eight columns; no CSS/renderer restyle needed. QA images/scripts/PDF/CSVs remain/tmp, not user deliverables.

## Not verified / risks
Genuine hosted authenticated report/CSV export not invoked: it writes an audit row and this task is code only. Isolated renderer+CSV helper checks are not hosted authorization acceptance. Skipped database/golden checks remain unverified. No full project lint rerun; unrelated existing lint failures remain outside scope. Historical export still joins saved expected to current claim lines; no snapshot consistency change. CSV header names intentionally changed; original amounts/other fields remain intact.
