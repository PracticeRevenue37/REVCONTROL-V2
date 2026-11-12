# Approved BAA canonical text and comparison

## Scope
- Cancel the Terms, Privacy Policy, report disclaimer and overcoding replacement; leave those texts and chart-review v4 untouched.
- Prepare the inactive canonical BAA version 2026-11-10 from the original eight-page approved PDF. Remove only the four enclosing square brackets around the two final liability amounts. Preserve every other word, name and signature-table cell.
- Keep the currently active 2026-09 signing screen, historical downloads and version constant unchanged. The new screen and database acceptance gate must still roll out together after the backup line.

## Files and results
- Add `src/data/baa/2026-11-10.ts` with complete legal text, explicit signature-table cells, deterministic UTF-8 serialization and its SHA-256.
- Update only the relevant BAA review documents to mark the amounts final and record the canonical hash.
- Save complete diffs under `docs/reviews/2026-11-11-baa/`: original PDF transcription versus new canonical text (only bracket removals), and current app agreement versus approved canonical text (all differences, not just amounts). Distinguish page furniture/whitespace from legal wording.

## Verification
- Independently extract all eight PDF pages and compare sections 1–9 plus every signature-table cell.
- Verify the unchanged PDF hash, canonical hash and exact two amount expressions using synthetic/offline tests; preserve legacy agreement tests.
- Report every difference, files changed and test results, then stop.

## Excluded
No database migration or data changes, signing, emails, uploads, prompt changes or publication. No new names or wording. No active-screen switch before the coordinated BAA rollout.