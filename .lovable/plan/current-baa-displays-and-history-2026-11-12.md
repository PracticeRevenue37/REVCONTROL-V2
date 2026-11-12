# Current BAA displays and history

## Verified read-only
- Real uploads are OFF.
- Summit has a 2026-11-10 agreement signed on November 12, 2026 at 12:01:19 UTC, with linked acceptance details and a stored PDF path. Its October 23 acceptance of 2026-09 is historical.
- Current repository code already shares `Baa.tsx` between onboarding step 4, `/app/baa`, and Settings, selects 2026-11-10, and uses the approved email-matched design. The reported old-version display is not explained by the current source; verify it with synthetic old-and-current acceptance data before claiming a fix.
- Summit's stored PDF has no recorded hash. Existing verification must remain fail-closed; code-only changes cannot repair this download blocker.

## Changes after go
1. **Onboarding step 4, standalone BAA page, and Settings:** centralize current-version selection, show “Signed version 2026-11-10” with the actual acceptance date and signer, and always show the approved current text in the existing email-matched design. Align the signed status with the existing `has_signed_baa()` read, without exposing private details. Refresh acceptance reads when returning to the page so a signature made in another tab is reflected. Never fall back to old acceptance as current.
2. **History:** show older acceptances separately under “Previous agreements”; retain their original dates and versions without placing legacy draft prose in the current agreement panel. A legacy-only practice still needs the current agreement.
3. **Practice detail for staff:** distinguish the current BAA from history instead of listing all versions as equal. Admin download must target the current agreement's explicit ID using existing authorized agreement reads and the existing protected download handler, not whichever agreement is newest. Preserve existing staff/admin permissions.
4. **Other BAA entry points:** check dashboard setup status, onboarding completion, upload warnings, admin lead-stage labels and aggregate counts, and email/PDF renderers. Keep backend-derived readiness and historical lead stages intact; do not rewrite SQL, text, email templates or historical PDFs that already behave correctly. Record remaining legacy any-agreement SQL projections/checks as out-of-scope findings, not as current-acceptance proof; existing SQL stays unchanged.

## Files and technical scope
- `src/pages/portal/Baa.tsx`, `src/pages/admin/OrgDetail.tsx`; small selection helper in `src/lib/` only if shared by both screens.
- `src/pages/portal/Onboarding.tsx` and `src/pages/portal/Dashboard.tsx` only if reproduction reveals a separate presentation problem.
- Tests alongside existing BAA tests; update `AGENTS.md` and task tracking for the shared current/history rule.
- Tables added: none. Existing `baa_agreements`, `has_signed_baa()` and staff detail reads only; no browser access to private `baa_acceptance_details`, no migration, policy or permission changes.

## Validation
- Synthetic tests: old plus current acceptance selects the current ID/date regardless of row order; legacy-only never counts as current; newer historical entries never replace current; downloads target the current ID.
- Preserve canonical SHA-256 `91de0aff019b9bca64466509b1c2bbae2a421f3ba0f50af76df6657b5e177bb0`; run existing canonical, PDF fidelity and stored-PDF tests plus the full suite.
- Synthetic browser checks at 390, 1024 and 1440px for wizard, standalone page, Settings and staff detail, including returning after another-tab signing and missing-current state. Intercept all writes/download responses; never generate, save or download Summit's agreement during testing.
- Inspect preview compilation diagnostics and record screenshots and results. Genuine signed-in acceptance/download remains unverified where preview session limitations prevent it.

## Boundaries and known risk
No database changes, publication, email sends, signing, storage replacement, flag changes, audit runs or report release. Summit's existing signed PDF remains untouched. Its missing hash requires a separately approved repair before the verified download can succeed; this plan will not weaken that check.