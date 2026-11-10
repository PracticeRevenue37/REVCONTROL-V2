# REVLENS product operations

## Delivered

- `/admin/product`: persisted flags, enabled state, 0–100 rollout and organization UUID allow-list. Edits require verified admin/MFA session plus fresh step-up, and write an audit event. 0% + enabled allows listed organizations only; Off overrides the allow-list. Stable MD5 organization/flag bucket controls rollout.
- `/status` reads `/api/health`; health is actual existing component telemetry, not invented availability. Only fixed component states, timestamps and explicitly public admin incident notes are returned. Refresh every minute. Existing `/api/public/health` is unchanged.
- `/app/whats-new`: authenticated release notes and Feedback → atomic support ticket + initial message. Existing SupportDesk shows these tickets. No email or analytics added.
- Previous report snapshots are accessed through a tenant/PHI-authorized audited RPC; new superseded marker distinguishes retained versions from withdrawn reports. Existing trigger assigns unique versions. SQL calculates changed finding IDs and fills an absent change note; engine calculations/payload construction stay unchanged.
- Previous-version views disable current-data exports and live action-tracker/encounter fetches. Historical PDF export is not implemented; latest PDF flow is unchanged.

## SQL and files

Applied once each: `drizzle/migrations/0075_product_operations.sql`, `0076_report_history_withdrawal_guard.sql`, `0077_product_operations_explicit_privileges.sql`; exact byte-for-byte mirrors: `supabase-source/migrations/0077_product_operations.sql`, `0078_report_history_withdrawal_guard.sql`, `0079_product_operations_explicit_privileges.sql`. **No SQL to run on the connected backend.** These contain the complete SQL to apply to an independently maintained environment after earlier numbered migrations.
Three new tables have RLS and explicit grants. Admin-only flag reads; signed-in session-valid release notes; public incident read. Practice owner/member can submit own feedback, coder/sales cannot; admin-only writes are guarded server-side. Report-history RPC uses existing `can_see_phi`, so sales/group/partner summary access is not widened. No engine SQL changed.
Implementation: `src/lib/product-operations.ts`, `src/components/product/FeatureGate.tsx`, `src/pages/{public/Status,portal/WhatsNew,admin/ProductOperations}.tsx`, three content routes and `/api/health`, shared portal/admin navigation and settings link, `src/pages/portal/Report.tsx`, `src/backend/fns/run-audit.server.ts`, root `AGENTS.md` and `roadmap.md`.

## Flag defaults

Known safe presentation features (`report_history`, `status_page`, `release_notes`, `feedback`) default On/100% until an admin saves a row. Unknown flags and billing default Off. Network/errors fail off in the UI. Flags never bypass BAA/upload locks, tenant permissions, step-up or publication holds. Existing earlier product features were not retroactively flag-wrapped.

## Billing blocker

Stripe enablement was offered after confirmation, but the activation form was declined. No Stripe code/products/webhooks were added, no card data stored, no paid access changed. Free audit / monthly Monitoring / one-off Tier 2 names are recorded; exact prices and Prompt 11 access rules were not supplied. Need Stripe activation, confirmed prices/rules, then test checkout + verified webhook entitlement before billing can be delivered. No secrets added.

## Verification

- 35 tests passed: `product-operations.test.ts`, `enterprise.test.ts`, `enterprise-api.test.ts`, `monitoring.test.ts`, `recovery-rules.test.ts`.
- Actual public `/status` opened; `/api/health` returned 200. Telemetry reported degraded email, other components operational; no incident notes. This is observed telemetry, not an email inbox test.
- Synthetic intercepted practice Feedback submitted and success appeared; release notes rendered. Admin one-practice flag saved after synthetic step-up and read back at 0% with only the named organization. Both pages at 390/1024/1440 had no horizontal overflow. Previous-version selection and warning rendered, but synthetic payload was intentionally empty: full historic report rendering/republish were not verified. No browser page errors.
- Database catalog confirms all three tables have RLS. Explicit privilege probe revealed inherited broader grants: corrective migration revoked them. Re-check confirms authenticated flag UPDATE and anonymous release SELECT denied. Withdrawal guard requires a current eligible published report before any history is returned. No practice data queried or mutated. Synthetic browser content exists only in the test script; no cleanup needed.
- Build errors corrected; latest automatic build OK.
- `tests/sql/product_operations.sql` is guarded disposable-only coverage; not executed (no isolated SQL stack). Authentic admin mutations, all-role RLS, republish/version readback, Stripe checkout, email inbox and full manual WCAG are **unverified**.
- No publish. Legacy older versions are not backfilled as superseded because an old unpublish timestamp cannot prove whether withdrawal was intentional.
