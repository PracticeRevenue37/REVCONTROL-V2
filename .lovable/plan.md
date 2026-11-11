# REVLENS — database-review fixes, 11 November 2026

## Approval boundary

This is **plan and SQL review only**. No SQL, credentials, hostname settings, feature switches, email sending, audit run or publication will change before your approval. Real uploads are confirmed OFF. A completed fresh **full backup with actual UTC time** is required before any database change. Prior held packages stay held.

## Seven fixes

1. **Cron credentials:** monthly job is managed and its handler accepts the managed credential; `call_app_job` uses a different private database token. Resolve a supported conversion to the requested private-config lookup before rotation; do not edit managed schedule commands through SQL or expose tokens. Coordinate both rotations with every caller/handler, then prove old credentials fail. Restoring leaked tokens is not an undo.
2. **Signed BAA copies:** fix the missing path write and swallowed storage failure. Store the exact signed agreement PDF privately; email its stored bytes to the signer through the existing bounded worker. Failed attachment means retry, never a success email without PDF. Existing signed BAA repair is a separately reviewed, idempotent backfill, not another signature.
3. **Turnstile:** confirm exact live/preview/project hostnames on the actual Cloudflare widget, then add only this app’s hosts. An accessible Cloudflare connection is not available yet. Keep verification enabled. Current app timings: script15s, verification10s, CAPTCHA probe8s/5min cache, one retry after1s; widget challenge timeout uses provider default. Preview currently uses official test keys and is not live widget validation.
4. **One view event:** reproduce the older duplicate path, then switch to one server-verified logging function using a per-page-visit ID. Retried or concurrent calls write one receipt/event; a new genuine visit logs again. Resolve organization from report; keep tenant/published/hold checks. Preserve historical hash-chain rows, history-view and download events.
5. **Query speed:** aggregate expected allowances once per payer/code and payer in Appeals while retaining identical formulas. Explicitly materialize shared data-quality scans. Do not raise timeouts or alter audit calculators. Synthetic before/after equality and query plans/performance are required.
6. **Partial runs:** separately commit the enum addition, then install completion/release guards and update status types/pages. A failed check must never be labelled complete or automatically published. Existing queue terminal failures stay failed; successful findings/math are untouched. Three historical complete runs with failed engines need a separately reviewed correction; no automatic report changes.
7. **Enterprise:** no Enterprise OFF switch exists today, so do not claim it is already OFF. Complete server/RPC/API gating with default OFF, retain summary-only tenant authorization and safe unbranded report/email fallback. Reproduce retained400 errors synthetically; keep OFF until acceptance passes. Full flag SQL waits complete boundary/writer inventory.

## SQL and undo register

Full review package: `docs/reviews/2026-11-11-database/README.md`.

| Order | Database proposal | Review SQL and undo |
|---|---|---|
| 01 | Cron lookup/schedule and both rotations | `01_cron_rotation.review.md` — blocked supported conversion; no unsafe executable schedule SQL |
| 02 | BAA PDF-record helper + signer-email trigger | `02_baa_copy.proposed.sql` / `02_baa_copy.undo.review.sql` |
| 03 | Appeals and data-quality performance-only functions | `03_query_performance.proposed.sql` / `03_query_performance.undo.review.sql` |
| 04 | Report-view receipts with deny-by-default RLS + authorized logger | `04_report_view_once.proposed.sql` / `04_report_view_once.undo.review.sql` |
| 05 | Partial enum value | `05_partial_status_enum.proposed.sql` — separate commit; rollback leaves unused enum label |
| 06 | Partial completion guard + release hold | `06_partial_status_guard.proposed.sql` / `06_partial_status_guard.undo.review.sql` |
| 07 | Enterprise OFF flag and full boundary gating | `07_enterprise_off.review.md` — complete SQL still blocked, not apply-ready |

These are review-set numbers, not applied migration numbers. Current mirror ends0138; final numbering follows the actual apply order. Every set gets a fresh application-time definition/ACL snapshot and independent transaction. Stop on first failed check. No migration created/applied now; no customer-email replay or historical run UPDATE hidden in the proposals.

## Files and technical scope

- Cron: `call_app_job`, `cron_token_ok`, `app_private.cron_config`, managed monthly schedule/handler; supported secure rotation required.
- BAA: `/app/baa`, Baa page, baa-download/send-email/email-delivery services; existing `baa_agreements.pdf_path`, email outbox/trigger; new service-only record function.
- Report views: `/app/audits/$runId/report`, Report page and all report-view callers; new `report_view_receipts` and `log_report_view_once`; retain old log rows.
- Speed: `appeal_workbench`, `data_quality_issues`, `data_quality_report`; unchanged tenant/PHI rules and output contracts.
- Status: `run_status`, `audit_runs`, failed engine/job metadata, hold/publication guard, shared types and every admin/practice status reader.
- Enterprise: existing handler, direct RPCs/API/webhook paths, menus and shared brand reads; no membership/RLS widening.
- Extend existing tests and `tests/sql/role_isolation_matrix.sql`; no new framework or changes to the13 audit checks, dollars, Summit golden, themes or existing RLS.

## Tests and limitations

Use isolated synthetic data; no live test copies. Test both credential rotations; exact BAA attachment/path and failed-send retries; concurrent view idempotency; NULL-edge Appeals and data-quality equality; 100k-line query plans/time; failed-engine partial/held release versus healthy complete; Enterprise OFF/direct-call/cross-tenant denial with branding fallback. Then all suites, changed-file lint and status screens at390/1024/1440 in light/dark.

Read-only evidence confirms1 missing BAA path,3 complete runs with failed engines and17 retained110200 events. Older exact duplicate/timeout windows are not retained. Successful statement statistics do not prove timed-out calls fixed. No implementation tests ran; PDFs/customer emails, deployed host configuration and genuine signed-in flows remain unverified. **Nothing will be published under this approval.**
