# REVLENS — 11 November 2026 database review

**Preparation only. Nothing applied, rotated, mailed, switched or published.** Uploads confirmed OFF. Fresh full-backup confirmation and separate SQL go are mandatory. Prior held QA/ledger/call-request approvals are not reused.

## Findings and proposed fixes

| Item | Verified evidence | Proposed fix / limit |
|---|---|---|
| Cron | Managed `monitoring-monthly` job 6, 3rd at 06:00 UTC; generated managed auth differs from `call_app_job` private row-1 token | Resolve supported schedule/auth conversion first; rotate both credentials with coordinated deployment. No secret reads or unsafe hand-authored managed schedule SQL. |
| Signed BAA | 1 signed agreement; 1 empty PDF path. `baa-download` uploads but never writes `pdf_path`; Baa page swallows store failures. Email worker re-renders latest agreement and can send without attachment after failure. | Persist exact agreement PDF once, queue/retry via bounded existing worker, attach stored bytes for that agreement, fail/retry rather than send without copy. Separate approved backfill for the existing agreement. |
| Turnstile | 17 retained `110200` errors; host-specific events include live, old preview and project sandbox. Current preview resolver uses official test keys. | Cloudflare widget hostname review needed; no linked accessible Cloudflare connection. Keep verification enabled; add exact used hostnames, not a platform-wide wildcard. |
| Audit log | 128 retained view rows: 113 run-scoped, 13 report-scoped missing organization, 2 run-scoped missing organization. Current report viewer itself does not log in SQL; current page logs once with a ref. | Do not assert two current callers as proven cause. One verified idempotent logging function + visit receipt; remove any duplicate legacy path after reproduction. Never delete old hash-chain rows. |
| Speed | Appeals expected allowance helper scans claim lines per denial; same allowances can be aggregated twice per organization, not per line. Data-quality base and issue scans should explicitly materialize. | Preserve every formula/predicate and authorization; synthetic EXPLAIN/equivalence benchmarks before applying. Successful pg_stat means do not prove timeout repair. |
| Partial | 3 complete runs have failed engine_jobs; enum lacks partial. Current queue terminal failures already mark runs failed, but publish code can write complete. | Add partial enum separately, guard completion and release, update all status readers/types. No scoring/engine/calculator changes, no automatic historical report withdrawal/release. |
| Enterprise | 72 retained HTTP_400 + four generic errors; no Enterprise feature flag exists; current handler has validated actions/error stages | Completed held static-quarantine SQL/undo: deny RPC/table entry points and return null optional branding. Compatible handler/API denial remains mandatory before service-role table reads; no promise the historical errors are repaired. |

Counts differ from the supplied Nov10 review because its exact time window/retention is unavailable: current Nov10-only report views 13, login successes17 and Turnstile timeout1. Those current counts do not invalidate the older 126/61 or 73/119 evidence.

Successful retained statement stats: appeal_workbench89 calls, mean126.60ms/max421.64ms; data_quality_report436, mean145.79ms/max1760.36ms. Timed-out statements may be missing. No production queries were benchmarked and no PHI data was opened.

## Turnstile hostname and timing review

Hostnames to review on the actual widget: `rcm-audit.lovable.app`, `id-preview--51e0241f-fb2f-410b-8ec9-c7580831a3bf.lovable.app`, `preview--rcm-audit.lovable.app`, `51e0241f-fb2f-410b-8ec9-c7580831a3bf.lovableproject.com`; reconcile `project--51e0241f-fb2f-410b-8ec9-c7580831a3bf.lovable.app` (stored cron target) with current live deployment before allowlisting. Only confirmed app hosts, no bare `lovableproject.com` wildcard or all Lovable tenants. Preview test-key traffic is not a production-key acceptance test.

Correction verified against Cloudflare's current client-error documentation: **110200 is Domain not authorized**, not timeout. 110600 means Challenge timed out; 110620 means Interaction timed out. Current app timings: script load15s; server Siteverify10s; auth-CAPTCHA probe8s with5min cache; one app retry after1s; widget `retry:never`; expired token remounts; timeout callback fails/retries. Widget challenge timeout is not explicitly configured; Cloudflare default applies. Cloudflare response tokens expire after5min and are single-use. No hostname settings changed.

## SQL register — every proposed database change

Numbers below are review order, **not reserved migration numbers**. Source mirror currently ends0138; next applied mirror is0139 only if no intervening approved migration. Keep source/live numbering aligned; no migration files created or applied now.

| Set | Proposed SQL | Undo | Ready? |
|---|---|---|---|
| 01 Cron schedule/private lookup/credential rotation | `01_cron_rotation.review.md` explains blocked supported conversion | Safe metadata/current handler capture; rotate forward, never restore exposed credential | Blocked; no pretend executable SQL |
| 02 BAA PDF-record helper and signer outbox trigger | `02_baa_copy.proposed.sql` | `02_baa_copy.undo.review.sql` | Full draft, worker coordination required |
| 03 Appeals set-based allowances + materialized data quality | `03_query_performance.proposed.sql` | `03_query_performance.undo.review.sql` | Full draft, equivalence/performance proof required |
| 04 Private report-view receipts and authorized idempotent function | `04_report_view_once.proposed.sql` | `04_report_view_once.undo.review.sql` | Full draft, caller/reproduction proof required |
| 05 Add partial enum label | `05_partial_status_enum.proposed.sql` | Keep unused enum label; never destructive enum rebuild | Commit alone before set06 |
| 06 Partial completion trigger and release hold | `06_partial_status_guard.proposed.sql` | `06_partial_status_guard.undo.review.sql` | Full draft, compatible status UI and publication paths required |
| 07 Enterprise static quarantine | `07_enterprise_gate.proposed.sql` | `07_enterprise_gate.undo.review.sql` | Complete held SQL draft; application/API gate and synthetic acceptance still needed |

Separate data operations: exact existing-BAA repair + signer mail replay; possible historical run status correction. Neither is included as silent DML. Each requires its own IDs/snapshot/undo/review before go. Emails and credential rotation cannot be undone; no synthetic test may send to customers. RLS and audit math remain unchanged except deny-by-default RLS on the new receipts table. Extend isolation matrix for new table/functions.

Fresh complete runs with failed modifiers engine: bc08a712-9183-4ae1-8e41-dc501b31c0d6 (Oct30 16:09:56.437528 UTC), 42ad86d9-ec03-4d8f-9d98-d39a72a9be5e (Nov2 11:17:05.062215 UTC), 4ad15d8a-fe7d-4a18-bf81-c22f36f96203 (Nov2 11:49:06.592833 UTC). None automatically relabeled by the held SQL; a separate approved data correction is required. Partial proposal also changes completion/release guards, not merely the enum; it does not change calculations or dollar values.

Full consolidated SQL/undo: FULL_SQL_REVIEW_2026-11-11.md. Cron remains unsupported for the requested two-token guarantee; no managed schedule mutation SQL invented. BAA undo deliberately retains PHI-free signer routing rather than reinstating the unsafe legacy email payload. Historical audit rows are untouched; new receipt helper needs every view caller switched and an idempotency test before claiming duplicate writes are fixed.

Review-time undo definitions are not application-time snapshots. Capture fresh definitions, owners, grants, triggers, flag state and target metadata just before applying. Stop if drift or any pre/post-check fails. Backup includes private config without exposing it in chat/source, plus protected storage inventory/copies and configuration needed to restore.

## Acceptance after approval

Synthetic isolated tests only: token rotation rejects both old credentials and accepts correct new callers; exact BAA version/path stored, signed PDF readable, attachment failure retries, signer gets one copy; parallel report-log retries create exactly1 hash-chained row with org/actor and fresh visit creates another; Appeals fields/numbers and data-quality findings/scores match before/after including NULL payer/CPT/units; 100k-line EXPLAIN benchmark; failed engine cannot become complete or publish, healthy run completes; every Enterprise denied path fails OFF without breaking unbranded report/email. All roles checked, all suites and changed-file lint, 390/1024/1440 light/dark status screens. No tests run for this planning-only turn.
