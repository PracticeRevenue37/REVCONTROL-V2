# Booking and server PDF — unpublished code, incomplete hosted acceptance

## Booking

Live read-only inspection: real uploads OFF; `call_requests` and intake function absent. No booking emails send now. Fiza confirmed team inbox `revlensucontrolbilling@gmail.com`; sender configuration was not changed.

Prepared native form at report entry points, business-only validation, server CAPTCHA/origin/verified identity handling, one team-only branded template, durable-save confirmation, restricted admin list, booking dispatch claim and Resend idempotency key. No CRM, applicant email or free-message collection. Other CRM features unchanged.

SQL/undo: `docs/CALL_REQUESTS_PROPOSED_2026-11-13.sql` and `docs/CALL_REQUESTS_ROLLBACK_2026-11-13.sql`, complete review proposals, UNAPPLIED. Tables: call_requests (admin-only) and call_request_email_leases (server-only). Browser cannot call intake/claim. Both require explicit grants/RLS and matrix checks. Undo stops intake/claim, skips pending/failed booking mail and explicitly revokes column privileges, preserving history. In-flight or already sent mail cannot be recalled. Stop worker and disable flag before undo. Backup confirmation + separate SQL go + isolated tests still required; files are not added to applied migration history.

Provider limitation: booking refuses non-Resend delivery with EMAIL_IDEMPOTENCY_UNAVAILABLE rather than sending without provider idempotency. Provider was not changed or identified. Atomic lease avoids simultaneous workers; provider idempotency has a bounded retention window, so indefinite exactly-once inbox delivery is not guaranteed. Mail attempts and provider acceptance/readback need staged integration testing.

Required three-per-email UTC-day and concurrent retry rules are in pending SQL, not proven by executing database tests. No live sends or persistence tests performed.

## Server report PDF

Existing same-host pdf-lib/fontkit/fonts reused; §, en/em dashes, recorded values, score rows, masking and page numbers verified in an offline synthetic PDF. No other host/vendor or AI gets report data.

Registered handler takes identifiers only, verifies session/step-up and OFF-by-default server_report_pdf flag, then requires `report_pdf_bundle`. **That function is intentionally not installed or supplied as guessed SQL.** It must deliver an authorized version-bound report model with Free/appendix/publication/tenant guards. Missing bundle fails closed. Current installed appendix function reads live claim/finding rows and cannot prove published-version fidelity. No fallback to it. Report download logs exact report ID before release; immutable ID binds version. Existing browser Print behavior remains while switch is OFF.

This is renderer/handler foundation, not a complete certified report exporter. Complete bundle SQL/undo, immutable publication snapshot provenance, full static web-section parity (current print mapper omits some screen sections), approved branding and all-block visual layout still need completion. Historical exports remain unapproved. No existing engine/math/RLS changes. Full Summit sample **not generated** because missing immutable appendices must not be substituted or invented. A read-only inspection found Nov4 run a23b2346 version7; not certified latest eligible target.

## Verification

- Full offline Vitest suite: 1,175 passed, 14 skipped, zero failed (171 files), before final formatting-only edits; rerun recorded separately below.
- Focused initial suites: 40 passed; new handler suites 11 passed; renderer suite 3 passed including text extraction for $861.02, §/dashes, 7/10, 1/1 and masked account.
- Focused lint: passed for new form/handlers/renderer/download helper/tests.
- Harness build: OK after type fixes.
- Browser visual check NOT PASSED: initial preview client cache had no bundle; supervised cache restart recovered it. Synthetic account fixture then loops in loading (/app), preventing form screenshots/submission. No production account or permissions bypass used. 390/1024/1440, screen confirmation and actual download UI remain unverified.
- Database matrix, daily/concurrency/undo probes, inbox receipt and full Summit PDF acceptance NOT RUN: isolated staging absent, SQL not authorized, version-bound snapshots absent.

## Main touched files

src/lib/call-requests.ts, email-templates.ts, report-pdf-download.ts, product-operations.ts; src/backend/fns/call-requests.server.ts, report-pdf.server.ts, report-pdf-renderer.server.ts, registry.server.ts, send-email.server.ts, email-delivery.server.ts; src/components/support/CallRequestForm.tsx, CallRequestsInbox.tsx, SupportDesk.tsx; src/components/admin/EmailPreview.tsx; src/pages/portal/Report.tsx; src/components/report-rcm/Report.tsx; scoped AGENTS.md; booking/PDF tests; tests/sql/role_isolation_matrix.sql; roadmap and SQL review files. No new secrets required by current prepared code; existing email/CAPTCHA configuration remains unverified.

Nothing published, applied, enabled, emailed, uploaded, recalculated or released.