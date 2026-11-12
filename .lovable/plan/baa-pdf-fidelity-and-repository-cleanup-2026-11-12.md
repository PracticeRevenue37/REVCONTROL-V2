# BAA PDF fidelity and repository cleanup

## Scope
- No database tables, policies, settings or stored PDFs will change. No publication, email delivery, reload, audit or report release will be requested.
- Email 2186 is already marked **sent**, one attempt, at **12 Nov 2026 12:17:06.420 UTC**. Real uploads are currently **OFF**.

## Changes
1. Replace the BAA PDF renderer's ASCII conversion with an embedded Unicode font. Preserve canonical punctuation, including §, —, – and curly quotes. Keep canonical agreement text and its hash unchanged.
2. Generate a synthetic agreement with the same fixed renderer, save the PDF and extracted text in `docs/reviews/2026-11-12-baa-pdf-fidelity/`, visually inspect every page, and quote the requested citation/dash lines. Never load, regenerate or replace Summit's signed PDF.
3. Share signature validation between the BAA page and acceptance handler: accept `/s/Name` or `/s/ Name` case-insensitively, reject mismatched names, and retain the existing standard `/s/ Name` storage using the entered signer name. No migration is needed.
4. Inspect the BAA step/footer for the reported `2026-05`. Current source uses `2026-11-10` and contains no old BAA label; remove an obsolete label only if its source is identified, without changing historical agreements or unrelated dates.
5. Rename repository-only copies in `supabase-source/migrations/` to the exact applied filenames in `drizzle/migrations/`, retaining byte-identical SQL. The existing one-number offset affects earlier mirrors too: align the entire set to preserve uniqueness, including the applied `0000` baseline. Explicitly verify 0150 fallback, 0151 BAA, 0152 LEIE, 0153 retention and 0154 appeals. Do not edit `drizzle/migrations/`, `supabase/migrations/`, or any applied migration folder.
6. Run all existing local test runners, including synthetic PDF extraction and signature tests, and check the preview's compilation result. Report excluded/skipped database tests separately; never use live data as test fixtures.
7. Save and present the next-publication inventory against the recorded published baseline. Distinguish publication itself from already-running scheduled jobs; do not promise scheduled email/audit/reload activity cannot occur independently.

## Files and tests
- PDF rendering: `src/backend/fns/email-delivery.server.ts`, bundled font asset and license; reuse installed `pdf-lib` and extraction tools (add font embedding support only if required).
- Signature validation: minimal shared helper, `src/pages/portal/Baa.tsx`, `src/backend/fns/baa-download.server.ts`.
- Tests: canonical PDF text extraction (compare all literal canonical content in order, normalizing layout whitespace only and substituting signature placeholders with synthetic values), signature space/case acceptance and name mismatch rejection, migration mirror exact-name/byte equivalence.
- Repository mirrors, `AGENTS.md`, `roadmap.md`, and result documents only as needed.

## Safety and publication caveats
- Publishing code does not apply these mirror files or change persisted switches, start a manual LEIE reload/audit, release report 8af1b3f4, or requeue a sent email.
- Existing schedules remain enabled and may process already-pending work after publication. Verify those paths in the publication inventory; email delivery status does not prove attachment fidelity or inbox receipt.
- Summit's existing PDF/hash repair remains outside this task and unapplied.

**Awaiting Fiza's “go” before code changes or test execution.**