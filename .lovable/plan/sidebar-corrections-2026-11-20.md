# Sidebar corrections

## Scope
Fix only the shared practice/staff sidebar. Preserve page content, branding, navigation, role permissions and mobile drawer behaviour. Real uploads were checked and are off. No database changes, SQL, secrets or publication.

## Changes
- Keep the desktop sidebar anchored at top 0, height 100vh, with a 16px left inset. Only the main content area scrolls. Logo, menu toggle and Sign out remain visible; only the inside of the PAGES panel scrolls, with its scrollbar hidden and its last item reachable above Sign out. Preserve this in expanded/collapsed states and keep the phone drawer viewport-bound.
- Show page tooltips only when collapsed, removing native title tooltips from expanded navigation. Use #111111 with #FFFFFF text in light mode and #FFFFFF with #111111 text in dark mode; 6px corners, no border and 12px text. Scope colours to sidebar tooltips, not other tooltips.
- Remove hover underlines. Use exactly #F15A24 for hovered labels in both themes, with #FFFFFF/light and #2A2A2A/dark hover pills, including selected rows. In collapsed mode the hovered icon circle takes the same pill colour while its icon retains its normal colour.
- Place SHORTCUTS inside its panel, keep 8px padding inside both panels, and show a 2px #F15A24 focus ring only for keyboard focus, not mouse clicks. Preserve page names, icons, sizes, other colours and behaviour.

## Verification
- Synthetic portal checks for staff/practice roles in Light/Dark/System at 390, 1024 and 1440px, plus the current 2060×1138 view at 80% zoom. Check collapsed/expanded states, scrolling, the last page item, mouse focus, keyboard focus, tooltips and browser zoom (representative 80%, 100%, 125%, 200%).
- Run the existing sidebar checks and full offline suite. Confirm preview compilation and no horizontal overflow.
- Deliver six screenshots: scrolled content, one hover and one tooltip in each of light and dark mode. No reference images or comparison are required. Genuine-account checks remain unavailable under the recorded preview sign-in limitation.

## Technical details
- Update `src/components/layout/DashboardWorkspace.tsx`, sidebar-scoped rules in `src/workspace-theme.css`, and semantic sidebar colour tokens in `src/styles.css`.
- Extend `tests/workspace-menu.browser.py` for regression coverage; update the sidebar architecture rule and roadmap when complete.
- Do not alter shared tooltip defaults, application/server access guards, audit logic, database policies or stored data.