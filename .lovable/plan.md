# Sidebar corrections

## Scope
Fix only the shared practice/staff sidebar. Preserve page content, branding, navigation, role permissions and mobile drawer behaviour. Real uploads were checked and are off. No database changes, SQL, secrets or publication.

## Changes
- Keep the desktop sidebar anchored at top 0, full window height, with a 16px left inset. Logo, menu toggle and Sign out remain visible while the main page moves; only the inside of the PAGES panel scrolls, with its scrollbar hidden. Preserve this in expanded/collapsed states and keep the phone drawer viewport-bound.
- Show page tooltips only when collapsed, removing native title tooltips from expanded navigation. Use #111111 with white text in light mode and white with black text in dark mode; small corners and no border. Scope colours to sidebar tooltips, not other tooltips.
- Remove hover underlines. Use exactly #F15A24 for hovered labels in both themes, with white/light and #2A2A2A/dark hover pills, including selected rows.
- Place SHORTCUTS inside its panel, retain panel inset around icon circles, and show a focus ring only for keyboard focus, not mouse clicks.

## Verification
- Synthetic portal checks for staff/practice roles in Light/Dark/System at 390, 1024 and 1440px, plus the current 1582×900 view. Check collapsed/expanded states, scrolling, mouse focus, keyboard focus, tooltips and browser zoom (representative 80%, 100%, 125%, 200%).
- Run the existing sidebar checks and full offline suite. Confirm preview compilation and no horizontal overflow.
- Deliver screenshots of scrolled content and hover/tooltips in both themes. Side-by-side reference comparison awaits uploaded reference screenshots; genuine-account checks remain unavailable under the recorded preview sign-in limitation.

## Technical details
- Update `src/components/layout/DashboardWorkspace.tsx`, sidebar-scoped rules in `src/workspace-theme.css`, and semantic sidebar colour tokens in `src/styles.css`.
- Extend `tests/workspace-menu.browser.py` for regression coverage; update the sidebar architecture rule and roadmap when complete.
- Do not alter shared tooltip defaults, application/server access guards, audit logic, database policies or stored data.