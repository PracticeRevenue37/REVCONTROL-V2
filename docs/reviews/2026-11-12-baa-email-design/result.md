# BAA correspondence design review

Implemented the approved presentation-only changes to the shared signing page and new PDF generation. No database, stored-file, feature-flag, email or publication actions were taken.

## What changed
- Dark header with existing REVLENS logo and company tagline; cream surround, white signing card, Outfit web type, white signature inputs, black rounded I Agree action with orange accent, preserved status and contact footer.
- New PDFs: existing logo embedded locally, dark first-page header, 10.5pt black Unicode body on white, section-heading keep-space checks and reserved footer area. Every page has page count, version and agreement ID.
- Canonical data is unchanged. SHA-256 test pins `91de0aff019b9bca64466509b1c2bbae2a421f3ba0f50af76df6657b5e177bb0`; extracted canonical prose characters remain exact in order, excluding wrapping whitespace and separate page furniture. § and both dash characters pass.
- Existing signed PDF read/hash verification and signing validation/handlers remain unchanged. Summit’s PDF was not opened, regenerated or replaced.

## Files
`src/pages/portal/Baa.tsx`, BAA-scoped additions to `src/styles.css`, `baaPdf` in `src/backend/fns/email-delivery.server.ts`, embedded existing-logo module `src/backend/fns/fonts/baa-logo.ts`, canonical/fidelity tests, one root AGENTS rule, roadmap and this review folder. Email templates/provider/send code and migrations were not changed. `changes.diff` records tracked presentation/test edits; the embedded-logo module is new.

## Evidence
- Full Vitest: 960 passed, 14 skipped, 0 failed across 148 files.
- Bun: 6 passed, 5 skipped, 0 failed. Python: 6 passed, 0 failed.
- Combined: **972 passed / 19 skipped / 0 failed**.
- Task-file lint: 0 errors, 1 existing Baa effect-dependency warning. Preview diagnostic: build OK.
- Synthetic browser: 390, 1024, 1440px ready-to-sign states, no overflow, 0 page errors and 0 acceptance/store requests. All backend/auth reads were intercepted; no genuine signing or hosted acceptance claimed.
- Synthetic PDF: 9 pages, about 54 KB. PDF skill used for extraction and visual review: all nine pages rendered/inspected; no missing glyphs, clipping, overlaps or blank pages in the final document.
- Initial issues corrected: fidelity test included extracted page counters (excluded explicit footer region instead); PDF wordmark replaced with the existing actual logo; inherited pill/grey input rules overridden inside BAA only; mobile footer spacing adjusted. One browser run hit a development reload, then passed at all three widths.

## Review files
`synthetic-baa.pdf`, `synthetic-baa.txt`, `generate-sample.ts`, `changes.diff`; phone and desktop screenshots were copied into Files for review (phone agreement overview and separate footer/status view).

## Not done / risks
No SQL or new secrets. No publication, email, audit, reload or flag changes. Existing PDFs intentionally retain their previous look; the new sample has nine pages rather than eight. Genuine hosted signing, database golden/isolation and inbox checks were not run; skipped tests do not imply acceptance. Surrounding onboarding/settings screens were not exercised end-to-end, though they use this unchanged shared signing component. Awaiting Fiza’s visual review, not publishing automatically.