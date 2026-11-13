# Public and portal accessibility review

## Scope

Code-only accessibility corrections; no publishing, SQL, database writes, real uploads, audit runs, AI calls or email sends. Real uploads were checked OFF.

**Public:** home (`/`), free audit, sample report (including dermatology/hearing variants), security, sign-in, privacy and terms.

**Portal:** setup wizard (each step), BAA, upload, column mapping, questionnaire, audits, report and appeals, including relevant menus, form errors and dialogs.

## Checks and fixes

1. Run the installed axe WCAG 2.1 A/AA checks on every page at **390 and 1440 px**, after fonts, content and animations settle. Include light/dark themes where offered and record unresolved axe contrast checks rather than treating them as passes.
2. Use populated **synthetic intercepted portal responses** with all backend requests blocked or fulfilled locally. Reuse existing synthetic session and fixture patterns; never exercise live writes. Public pages use the actual local preview.
3. Check keyboard tab order, visible focus and focus not hidden by sticky bars, menu/dialog keyboard behavior, accessible field and screen-reader names, heading hierarchy and landmarks, and form error announcements. Use the existing controls and design tokens for fixes.
4. Check **200% browser zoom/text enlargement**, readable controls and content, and no clipping or loss of functionality. Allow internal scrolling for genuinely two-dimensional tables; check the actual zoom behavior rather than treating a CSS scale screenshot as proof.
5. Fix critical findings first, then remaining contrast/focus/layout/label issues one at a time. Restrict changes to shared presentation and the requested pages; preserve existing theme identity, legal/BAA wording, navigation, handlers, security and audit calculations.
6. Rerun the same checks after fixes. Keep a small reusable accessibility runner and synthetic fixtures in the project; run relevant existing tests and the safe local suite. Do not add copy/styling snapshots or weaken the existing live-target test safeguards.

## Deliverable

Save `docs/reviews/2026-11-13-accessibility.md` with one row per page/state and results for both widths, themes, zoom and keyboard checks. Include severity, affected page/component, what was fixed, remaining issues and blocked checks, test counts and changed files.

**Pass wording:** distinguish an automated axe pass from manual accessibility verification. Zero automated violations alone is not a complete WCAG certification. Actual assistive-technology behavior and real authenticated persistence remain unverified unless exercised; populated intercepted portal checks will be explicitly labeled synthetic.

## Technical scope

- Reuse `axe-core`, Python Playwright and existing portal fixture patterns; do not add a new package or bypass authentication in application code.
- Likely presentation files: `src/styles.css`, shared UI/layout components, requested public/portal pages and their already-existing route wrappers only when relevant.
- No tables or permissions added or changed. If any fix requires SQL or a business-rule change, stop that part and report it.
- Preserve existing leaf page metadata; inspect all scoped content routes before completion.
- The separate eight-alert SQL proposal remains blocked and is not part of this work.

## Approval boundary

Wait for Fiza’s **go** before implementing fixes or adding the audit runner. The initial homepage screenshot and tooling review are read-only preparation, not an accessibility pass.