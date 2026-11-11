# Duplicate-feature cleanup review

## Scope

Review both staff and practice portals. Remove confirmed redundant controls only after approval; do not delete similar-looking features with different roles, permissions or data. Real uploads are confirmed OFF. Do not publish, change switches, touch patient files, clean ledger rows or alter audit logic.

## Confirmed candidates

| Repeated item | Where it appears | Proposed single location |
|---|---|---|
| Page navigation | Header's first six page links and the full menu drawer | Keep the full labeled drawer; remove the duplicate header page strip in both portals. |
| Help / support shortcut | Header help button, drawer footer, and the support page's drawer entry | Keep the role-appropriate drawer page entry. Keep a fallback footer link only for staff roles without a support entry. |
| Sign out | Account menu and drawer footer | Keep the account menu action. |
| Settings shortcut | Account menu and full drawer | Keep the drawer Settings entry; retain the account-menu fallback for staff roles without that entry. |
| Staff two-factor card | Admin Settings → Two-step verification and My account | Keep the account card with password/session controls; remove the duplicate admin-settings tab and make Security policies the default tab. Staff MFA requirements and recovery-code verification stay unchanged. |

These are confirmed repeated presentations, not evidence of duplicate backend business features.

## Keep separate

- Practice recovery ledger versus staff aggregate recovery totals: different scope and data visibility.
- Appeals, Recovery, Claim scrubber and QA: different stages of work, not interchangeable features.
- Human Support inbox versus Audit Guide: different services; both remain.
- Plans & limits versus Product switches: entitlements versus rollout/access switches; both remain.
- Settings → Feature flags already links to Product operations rather than implementing another editor. Keep the link and the staging tools; do not call them a duplicated feature.
- Reference data, uploaded practice files and data connections: different sources and workflows.
- Dashboard quick operations such as reference reload and audit-log integrity: overlapping commands may have different verification paths. Review first; do not delete or rewrite them in this presentation-only cleanup.

## Technical scope and checks

- Update `src/components/layout/DashboardWorkspace.tsx` for both portals, `src/pages/admin/AdvancedSettings.tsx` for the duplicate account tab, and only the directly affected layout styles/tests.
- Preserve all existing routes and route guards, plan filtering, unique page icons, page-name hover tooltips, section dividers, search, theme selection and authenticator checks.
- No tables, SQL, migration, secret or data changes.
- Test role-specific support/settings fallbacks and sign-out availability with synthetic sessions, retain icon uniqueness tests, and verify menu navigation at 390/1024/1440px in light/dark.
- Run the existing test suites with their intended runners and changed-file lint. Report failures and skipped acceptance honestly.

## Approval boundary

Approve this narrowly scoped removal list before application code changes. Any additional overlapping business feature needs evidence and a separate reviewed keep/remove decision, not automatic deletion.