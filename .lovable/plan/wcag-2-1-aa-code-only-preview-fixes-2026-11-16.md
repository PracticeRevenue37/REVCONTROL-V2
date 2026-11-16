# WCAG 2.1 AA — code-only preview fixes

## Scope
Review every public content/auth page and every practice/staff portal route, including parameterized report, sample, status, mapping, QA and organization pages. Keep existing design and all three themes. No database, auth policy, audit math, feature activation, email, or publication changes.

## Current findings
- Signup login link is distinguished only by color: add the existing underline treatment.
- Pricing comparison scroll region cannot receive keyboard focus at phone widths: add the shared labeled/focusable scroll-region pattern.
- Source-confirmed missing labels: admin audit-log filters/dates, engine-setting values, QA practice filter, organization report change note.
- Shared Field description IDs overwrite caller instructions; merge rather than replace.
- Shared segmented controls declare tabs but lack full keyboard/panel relationships; inspect usages, use ordinary pressed-button groups for filters and correct tab semantics for panel navigation.
- Dashboard heading order and Reference import error announcements need corrections.
- Verify ColumnMap keyboard scrolling, small-width grid clipping, route focus and all field errors before changing those areas.
- Homepage transient contrast warnings disappeared once reveal animations finished. Leave its design unchanged unless a settled-state failure is reproduced.

## Implementation
1. Reuse existing shared Field, Alert, Button, Radix controls and semantic design tokens. Add names/associations, visible focus and correct heading levels without visual redesign.
2. Reuse existing localhost synthetic authentication interception; block outbound/action requests. Supply explicit populated fixtures and expected heading assertions per route; unknown/missing fixtures are Left, never Passed. No hosted data or credentials.
3. Check desktop and 390px, 1024px, 1440px; include 200% zoom and 320 CSS-pixel reflow. Exercise Light, Dark and System modes. Verify actual clipped elements and scrollability, not just document width.
4. On each page verify contrast, keyboard order/focus, labels, accessible errors, alt text and heading hierarchy. Test menus/dialogs and one next interaction, including validation/refusal messages, without hosted writes.
5. Run automated axe A/AA checks after animations settle; use browser screenshots and keyboard tests to verify fixes. Run the existing tests for modified shared components and relevant regression files. Keep synthetic checks separate from genuine authorization and manual screen-reader certification.

## Deliverable
`docs/reviews/2026-11-16-wcag/RESULT.md`: every public and signed-in route marked Passed, Fixed or Left, with exact check coverage, remaining failures/blockers, tests and modified files. Initial inventory is in INITIAL_REVIEW.md. Save code changes in preview only; do not publish.

## Constraints / remaining risks
No new tables or SQL. No accessibility certification from an empty/redirected screen or automated checks alone. Pages blocked by unavailable fixtures/disabled features will remain Left with a named reason. Genuine authenticated backend checks remain unavailable under the known preview session limitation. Initial browser checks completed; application fixes wait for this plan's go.
