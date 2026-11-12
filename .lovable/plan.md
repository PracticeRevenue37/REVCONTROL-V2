# Email-matched BAA signing page and PDF

## Scope and safeguards
- Styling only. Keep the approved agreement unchanged, including all punctuation, signature labels and party names. Its canonical SHA-256 stays `91de0aff019b9bca64466509b1c2bbae2a421f3ba0f50af76df6657b5e177bb0`.
- No database changes, migrations, flag changes, publication or email sends. Real uploads were checked and remain OFF.
- Never regenerate, replace or repair Summit’s existing signed PDF. Existing signed files continue through the unchanged stored-file/hash verification path.
- No changes to signing validation, permissions, acceptance recording, redirect behaviour, audit logic or email delivery.

## Signing page
- Match the existing “Your BAA is signed and approved” email: dark header band, existing REVLENS logo, and `by UControl Billing · Revenue Cycle Management` beneath it.
- Use a cream surround and one white agreement/form card, Outfit typography, email-matched colours, restrained borders and spacing. Keep the legal text readable, with clear section headings.
- Restyle the existing signature fields and existing **I Agree** button: black rounded action with the email’s orange accent. Preserve disabled/loading/error states, keyboard focus and the existing status line.
- Use the same company/contact footer line: `REVLENS by UControl Billing · Revenue Cycle Management · support@ucontrolbilling.com · ucontrolbilling.com`. Do not copy the email-only “You received this email…” paragraph.
- Keep branding/footer outside the approved agreement text. Apply the same BAA treatment to the standalone page and its existing onboarding/settings uses, without changing their surrounding screens or nesting extra cards.

## Signed PDF
- Add the matching dark logo/header band on page 1 only. Keep every legal-body page white with black text, normal readable body size (about 10.5–11 pt), comfortable line spacing, clear headings and print-safe margins.
- Retain the currently bundled licensed Unicode font and bold variant, which preserve **§, — and –**. The signing page uses Outfit as in the email; the PDF keeps the verified Unicode font rather than risking character substitution for an exact font match.
- Reserve footer space on every page. After pagination, add the company/contact line plus **Page X of Y**, BAA version and agreement ID, outside the legal text. Avoid orphaned headings, clipping and collisions with signatures.
- Keep the existing signed-record details and canonical signature content unchanged. Styling affects newly generated PDFs only, not retained signed files.

## Files and implementation details
- `src/pages/portal/Baa.tsx`: signing-page presentation and its shared `BaaDocument`.
- `src/styles.css`: BAA-scoped semantic colours and styles; no global theme or homepage changes.
- `src/backend/fns/email-delivery.server.ts`: only the existing `baaPdf` layout; provider/send functions remain untouched.
- Reuse `src/components/layout/Brand.tsx` / the existing logo asset and current UI controls. Do not restyle the shared Brand or Button globally.
- `src/lib/email-templates.ts` is the read-only design reference; no email wording or layout changes.
- Extend `tests/baa-pdf-fidelity.test.ts` and, if needed, `tests/baa-canonical.test.ts`; retain existing signature, download and email-safety coverage.
- Save the synthetic sample, extracted text, diffs and review notes under `docs/reviews/2026-11-12-baa-email-design/`. Record any structural rule in the existing project guidance only if needed.
- Tables to add/change: **none**. SQL to run: **none**. New secrets/dependencies: **none expected**.

## Checks and review deliverables after “go”
1. Pin the exact canonical hash and check every canonical prose character remains in order in extracted PDF text. Account only for wrapping whitespace and exclude page furniture from this comparison; continue checking § and both dash characters explicitly.
2. Verify all pages have the correct page count, version and synthetic agreement ID; keep the existing immutable-download and exact-attachment tests passing.
3. Generate a PDF locally with the existing synthetic fixture, never through an acceptance/store/email request. Render and visually inspect every PDF page, fixing any overlap, missing glyphs, clipped text or orphaned headings.
4. Use synthetic browser interception for the signing page, with all real write/send requests blocked. Capture phone **390px** and desktop **1440px** screenshots and inspect **1024px** too. Check readable text, no overflow, fields/button/status states and keyboard accessibility. Do not use Summit to sign or download.
5. Run the full available repository test suite; report passed/failed/skipped counts and any unavailable checks. Inspect preview compilation diagnostics without publishing.
6. Show the synthetic PDF and phone/desktop screenshots as attachments for your review, with the exact text/hash check and a concise diff summary. Nothing goes live automatically.

## Not included / risks
- No redesign of emails, other legal pages, portal navigation or existing signed agreements; no BAA hash repair or Appeals fix.
- Synthetic page checks are not genuine hosted signing acceptance. Existing PDFs keep their old appearance. New PDF layout may change page count, but never approved wording.

**Waiting for your “go” before implementation or sample generation.**