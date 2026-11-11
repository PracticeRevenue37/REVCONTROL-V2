# Report PDF fixes (Summit 6 Nov report)

## Server-side PDF: effort, so print fix first
A real server PDF built from the saved report can't reuse the current printing. The live server can't run a browser, so all 9 pages, the charts and the tables would have to be redrawn with a PDF library, and both layouts would then need to stay identical. **Estimate: 3–5 days plus a side-by-side check.** I propose the print fixes below now, and the server PDF as a separate, default-OFF task later.

## Print fixes (presentation only, no data or math)
1. **No browser date/time header or URL footer:** set the printed page margin to 0. That is where the browser draws its own header and footer, so with no margin there's nowhere to draw them. The report's own pages then add the white space as inner padding. The preview URL and audit ID will no longer print. The browser title stays as practice + report name.
2. **No blank page 2:** two print rules conflict (0.6in vs 0.5in margins), and the cover forces a 9.7in minimum height that overflows the page, which leaves a blank page behind it. Fix: one set of page rules, and each report page sized to the usable page height with one page break after it, never extra.
3. **One page counter:** removing the browser footer leaves only the report's own "x / y".
4. **Verdict column:** keep "Issues", "Watch" and "OK" on one line (no wrapping inside a word), with a fixed minimum width for that column.
5. **REVLENS once:** the logo already shows the REVLENS name. Remove the repeated text name next to it and the "/ REVLENS" after the practice name on the right. Partner-branded reports keep their partner name.

## Check
Print the Summit 6 Nov report to PDF from the preview, using a test session made only for checking, and show pages 1, 3 and 9. I'll check that no URL, audit ID or date header appears, that there's no blank page, one counter only, the verdict words stay whole, and REVLENS appears once. Then run the full test suite. No publish.

## Not changed
Report figures, the saved report data, the engine, database, and the web (on-screen) view of the report.
