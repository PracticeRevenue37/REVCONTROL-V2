# BAA signature table and Appeals save-rule proposal

## Changes after your go
1. **BAA PDF signatures:** replace the repeated `Field - Business Associate` / `Field - Covered Entity` lines with a bordered three-column table: **Field | Business Associate | Covered Entity**. Use the existing canonical signature rows, retaining every label, party name and filled value. Wrap long cells, keep rows together and repeat the table header if pagination requires it. Preserve the approved canonical hash and Unicode font.
2. **Signature record time:** retain exactly one UTC line and show the second line as **Signed at (America/New_York)** using the same signing instant and daylight-saving-aware New York conversion. The synthetic fixture currently supplies `timezone: "UTC"`, which causes the duplicate label; ensure the PDF's requested New York line does not depend on that fixture value.
3. **Review sample:** generate a new versioned synthetic PDF locally, not through signing/storage/email actions. Render and inspect every page; show pages **8 and 9** as images plus the PDF. Keep the signature record on its own page for this sample so the requested page-9 comparison remains available. Do not alter Summit’s retained PDF or overwrite the previous review sample.
4. **Appeals SQL — proposal only:** save the full current `appeal_save_letter` definition and exact undo outside all applied migration folders. Change only the placeholder-removal expression from `[A-Z_]+` to `[A-Z0-9_]+`, matching the application’s existing valid-placeholder syntax. Preserve text-length validation, authorization, writes, audit logging, function security and grants. No SQL will be applied.

## Files
- `src/backend/fns/email-delivery.server.ts`: PDF signature table and New York timestamp only.
- `tests/baa-pdf-fidelity.test.ts`: adapt signature-value checks to table extraction while preserving exact canonical prose checks; add the UTC/New York instant checks.
- `docs/reviews/2026-11-12-baa-email-design/`: versioned sample and page-8/page-9 images.
- `docs/reviews/2026-11-12-appeals-placeholder/`: full proposed SQL, exact undo, before/after diff and synthetic SQL assertions.
- Add a focused repository test beside existing Appeals tests to verify the proposal’s expression accepts `{{ICD10}}` and other valid digit-containing placeholders, but rejects literal numbers, numbers mixed with valid placeholders, and digits in malformed placeholders. Include isolated SQL assertions for later execution on a disposable test database; never run them on live data.
- Update the current task list and review notes. No page restyling, canonical-data edits or migration-folder edits.

## Checks
- Run canonical/PDF/signature/download/email-safety and Appeals-focused tests, then the full available offline suite.
- Assert New York time for `2026-11-12T12:37:00Z` is **7:37 AM**, with one UTC label and one America/New_York label; check a daylight-saving summer instant too.
- Inspect all rendered PDF pages for table clipping, overlap, missing §/dashes and correct page footers.
- Report pass/fail/skipped counts and distinguish offline proposal checks from database execution.

## Safeguards / not included
Real uploads checked OFF. No database changes, SQL application, publication, emails, actual letter generation/save or stored PDF replacement. No Appeals permission changes, deadline changes, audit math or feature-flag changes. SQL execution testing requires an isolated database and remains unverified if unavailable.

**Waiting for your go before code, SQL-file or sample changes.**