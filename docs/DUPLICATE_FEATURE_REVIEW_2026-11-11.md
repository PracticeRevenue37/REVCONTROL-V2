# Duplicate review — 11 November 2026

Approved presentation-only cleanup completed. No database, SQL, secrets, switches, audit calculations or publication changes.

| Removed repeated presentation | Kept |
|---|---|
| Header's first six page links | Full labeled menu and page search |
| Header Help button and repeated drawer support footer | Support menu entry; sales fallback remains as before |
| Drawer Sign out | Account menu Sign out |
| Repeated account-menu Settings | Drawer Settings; non-admin staff use My account once |
| Admin settings Two-step verification tab/card | My account TwoFactorCard; Security policies is the default admin-settings tab |

Coder's old Help shortcut pointed to My account; it was removed rather than implying support access. No role permissions were changed. Sales' existing support fallback was preserved, but support permission acceptance is not established by this synthetic UI test.

## Distinct capabilities retained

Staff aggregate recovery/practice ledger, Appeals, Claim scrubber, coder QA, human Support/AI Guide, plans/product switches, reference uploads/feed connections, report viewing/history/review/publication all serve different scopes or stages. Shared roster editors in Practice setup and Settings are initial setup versus maintenance entry points, not copied implementations. Dashboard operations remain unchanged because their verification paths can differ.

## Changed files

- `src/components/layout/DashboardWorkspace.tsx`
- `src/pages/admin/AdvancedSettings.tsx`
- `tests/workspace-menu.browser.py`
- Layout architectural notes and roadmap.

## Verification

- Synthetic localhost admin, sales, coder and practice-owner checks: 24 combinations (390/1024/1440px, light/dark) passed. Checked menu open/close/navigation, tooltips, duplicate shortcut absence, role fallback visibility, My account/Profile and actual synthetic sign-out to login.
- Admin settings opens Security policies with no duplicate two-factor tab.
- 811 Vitest tests passed, 4 skipped. Three Bun-specific files cannot import under Vitest; their intended Bun run passed 6 tests with 5 database-golden skips. Combined: 817 passed, 9 skipped, zero failures under intended runners.
- Changed-file lint clean; latest preview build OK.
- No real-account permission test or isolated database golden acceptance performed. No patient data inspected.

Rollback: restore the two presentation files and the prior browser test; no database rollback needed.