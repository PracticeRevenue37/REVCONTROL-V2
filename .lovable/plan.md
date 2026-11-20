# RevControl portal sidebar

## Scope
- Replace navigation presentation in both the practice and staff portals; keep RevControl logo, brand colours, page content, existing routes and role/plan permissions.
- This replaces the earlier desktop hidden-drawer choice. No homepage, audit math, SQL, RLS, stored reports or publication changes. No tables or secrets needed.
- Before implementation, confirm real uploads remain OFF; stop if ON or unverifiable.

## Layout and appearance
- Desktop/tablet from 768px: sidebar participates in page layout, roughly 64px collapsed by default and 220px expanded. Content moves with it, never underneath it.
- Logo, 40px circular menu toggle and bottom Sign out stay fixed. A tall, internally scrolling main panel and a smaller SHORTCUTS panel use the requested rounded shapes and theme-specific surfaces.
- Use 36px circles with unique 18px page icons, 8px spacing and page-name tooltips. Expanded rows show 14px names; the selected row uses the requested pill, shadow, bold label and contrasting circle.
- Move Light/Dark/System into the top-right account menu; remove the sidebar close button. Use semantic portal tokens for the specified light/dark colours, with accessible label contrast.
- Phones below 768px: the header menu opens the expanded sidebar as a drawer; outside tap and Escape close it, focus is contained and returns to the opener.
- Persist expansion in browser storage keyed to the signed-in user, following existing account-cache conventions. Animate width for 200ms unless reduced motion is enabled.

## Navigation
- Arrange existing practice links in the supplied order: Dashboard, Audits and reports, Appeals, Claim scrubber, Recovery, Trends, Alerts, Payer contracts, Upload center, Practice setup, Workflow questions, Help & support, What's new & feedback, Settings.
- Keep existing visibility/access rules: this styling request will not grant Appeals or any other page to a currently unauthorized role.
- Practice shortcuts: Upload center, Audits and reports, Help & support. Staff shortcuts: Support inbox, QA queue, Organizations, filtered to the current role's permitted destinations.
- Keep staff page order and permissions; retain tour targets and existing search behaviour. Remove heavy navigation group headings/dividers.

## Technical scope
- Reuse `DashboardWorkspace`, existing controls, Brand/Logo, theme selection and navigation inputs from `PortalLayout` and `AdminLayout`.
- Update scoped `workspace-theme.css` and only necessary shared CSS; keep public and print styling unchanged.
- Update affected sidebar tests and layout guidance to match the new structure. Preserve the duplicate-icon test.

## Acceptance and screenshots
- Add focused behavioural regression tests for per-user expansion/default state and role-filtered shortcuts; run affected tests and the full offline suite.
- Check both portals at 390, 1024 and 1440px in Light/Dark/System: no overlap or horizontal scroll, readable selected/inactive states, keyboard navigation, focus rings, scrolling, Escape/outside close and reduced motion.
- Use synthetic fixtures for portal visual checks; report genuine signed-in checks separately rather than claiming synthetic checks prove live access.
- Deliver six screenshots: desktop collapsed, desktop expanded and phone drawer, each in light and dark. Put them beside the reference images once those images are supplied; currently only the written brief is available.
- Report tests, files touched and remaining limitations. Commit approved changes; do not publish.