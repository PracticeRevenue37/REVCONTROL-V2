# Trends/Alerts investigation — 23 November 2026

## Approved application — 23 November 14:31 UTC
- Fiza gave explicit go with today's confirmed manual export as backup and UNDO.sql as rollback. Fresh uploads.accept_real=false; baseline definition b2294f9d475f8dcd2ca87dea4ad61814.
- Applied migration 0174_trends_monitoring_read_path_guard.sql. The approved proposal is unchanged except that outer BEGIN/COMMIT are supplied by the migration tool's managed transaction. Function bytes, timeouts and both guards are identical. Applied source mirror is byte-identical.
- Ran POSTCHECK.sql verbatim through the privileged SQL tool: BEGIN READ ONLY, both monitoring_review_reason and run_hold_reason calls, assertions, ROLLBACK. Tool returned success with no exception.
- Independent post-apply definition MD5: aea14acb218812973cb984219245884f. Owner postgres; ACL before/after exactly `{postgres=X/postgres,service_role=X/postgres}`. anon EXECUTE=false; authenticated EXECUTE=false; service_role EXECUTE=true. No grants/RLS changed.
- Summit before/after:45 monthly_metrics rows,0 monitoring_alerts rows; uploads remain OFF. No monitoring jobs, report publication, email or audit calculation changes.
- Genuine owner HTTP/screens and the separate historical-month publication mismatch remain outside this application check; this verifies the read-only function chain, not complete owner-visible history restoration.
- Earlier "None applied" statements below describe the prior proposal-only investigation, not current application status.
- Post-application full offline Vitest:1363passed,14skipped,0failed; preview buildOK. No rollback applied and nothing published.

## Confirmed changes (unpublished)
- Both email shells remove only the decorative Unicode asterisk. No new image, copy, sender, settings or deliveries.
- Trends preserves separate endpoint and fixed error code for monthly_metrics, audit_runs and reports failures; raw database messages are never shown or logged. Alerts/history/no-data reads use the same safe diagnostics.
- Missing/all-null chart measurements show “Not enough history yet”; usable months remain visible. Six-month baseline warning is separate from errors. Chart axes include existing targets. No audit arithmetic changed.

## Exact failing owner request: still blocked
Fiza reports the old “Trends are unavailable right now.” and Alert centre “Waiting for monthly history”. That string exists only in the prior commit, not the working source. Hosted preview status at 14:14 UTC still serves b757751b (build finished 14:02:45 UTC); working diagnostics are not served until this request is committed. Live-tab inspection repeatedly returned no_active_preview_viewers despite Fiza opening Trends. Owner impersonation unavailable to this workspace role. Requester session is not the Summit owner and is invalid for genuine app acceptance; its empty reads prove nothing about owner permissions. No synthetic failure has been represented as the real error.

No matching failing Trends/Alerts HTTP requests or error codes were found in available backend logs. Direct table failures previously discarded the original error and did not report it. Therefore the original endpoint, code, raw message and cause are **not established**; do not guess a permission regression.

## Read-only findings
- uploads.accept_real false.
- authenticated SELECT exists on monthly_metrics, monitoring_alerts, monitoring_no_data, audit_runs, reports and payers. Publication-helper EXECUTE and all checked RLS helpers are intact.
- Live monthly tick already accepts Complete/legacy monitoring (md5 faf5697067bca3a6a47f007693200831), not the stale repository warning. No change needed.
- Summit has 45 metric rows across 11 months (Nov 2025–Sep 2026): 33 payer denial-rate, 11 collection-rate, 1 A/R. No monitoring alerts. Only Oct 2026 is a linked monitoring run with a current published report; metric months do not overlap. The existing publication gate therefore excludes historical metric months from practice reads. This is a separate visibility mismatch, not proof of the thrown error.
- No active Summit demo batch exists. Do not bypass publication gates, invent reports/metrics, relabel runs or run monitoring jobs to fill history.

## SQL status
None applied. The related-flow sweep found a concrete read-path defect: reports RLS calls report_release_visible -> run_hold_reason -> monitoring_review_reason -> monitoring_compute_metrics/monitoring_detect. These last functions write/delete metric rows and upsert alerts. Summit's published October run has no review-cleared timestamp, so it reaches this path rather than returning early. A read-only GET therefore attempts writes. The expected database refusal is 25006, “cannot execute DELETE in a read-only transaction”; the original owner's actual HTTP error/message remains unobserved, so this is a source-supported cause, not a captured response or permission change today.

PROPOSED.sql wraps only the two recomputation calls in a transaction-read-only check. GET uses saved results; write-capable publishing/jobs keep their existing recomputation. No RLS, grants, exclusion checks, thresholds or audit calculations change. Baseline md5 b2294f9d475f8dcd2ca87dea4ad61814; proposed md5 aea14acb218812973cb984219245884f. Exact definition guard and postcheck, timeouts, unchanged restricted execution check; UNDO.sql requires the proposed hash and restores baseline bytes. POSTCHECK.sql tests the Summit read-only hold chain with unchanged metric/alert counts and rolls back. Local replacement/undo checks passed, but no isolated database runtime acceptance was performed. Backup confirmation and explicit go are required before application. This does not restore previously publication-filtered historical months; do not widen that gate.

## Related-flow sweep (read now; not claimed as live acceptance)
| Place | Rule result |
|---|---|
| Practice Trends and Alerts, including compact Alert centre | Shared safe table error diagnostics; short history distinct from errors; existing targets visible; synthetic owner/member checked |
| Admin organization details, compact Alert centre | Same shared reader; correction inherited; code read, not signed-in admin acceptance |
| MonitoringGate and unused PlanNotice | Found discarded organization errors/missing row falsely labelled Free; now explicit safe access error instead of upgrade claim |
| DemoNotice | Uses existing guarded RPC and label, does not create data/jobs; code read |
| Monthly tick/dispatch, hourly cron, queue enqueue | Source/live definitions read; Complete eligible, TEST skip retained, dispatch failures distinct from not-due/no-data; no job executed |
| Report publication, monitoring_on_report, monthly review/reminders | Source/live definitions read; publishing remains the write path; read-side recomputation defect proposed only |
| monitoring_month_published and monitoring_set_alert_status | Definitions read; tenant/publication checks and logged state changes retained; no alert updated |
| monitoring_compute_metrics and monitoring_detect | Definitions read; existing math/thresholds untouched, no functions executed |
| Six auth templates + auth preview/webhook | All share AuthNotice/EmailFrame; asterisk absent; handlers read, no real auth delivery tested |
| 22 app templates, invitation test, registered preview/send | All share AppNotice/EmailFrame; asterisk absent; source read and rendering/privacy tests passed |
| Raw admin EmailPreview, email test/send-email/delivery | All derive fixed renderEmail/shared shell; asterisk absent; sender/idempotency unchanged, no emails sent |
| Five older static auth HTML files | Code read: no decorative asterisk; different older branding retained because this request forbids other email changes; hosted use remains unverified |

The legacy worker follow-up helper also ignores some query errors, but it is a background-delivery path rather than the requested Trends/Alerts presentation fix; left unchanged. No settled records or sent notices were changed.

## Checks and limitations
- Full Vitest rerun: 1,362 passed, 14 skipped; initial default-5s run had one existing email-import timeout, resolved by 15s test timeout, no test code weakened.
- Flow-sweep rerun: same 1,362 passed/14 skipped, build OK; synthetic owner/member Trends and Alerts access-error scenarios pass, never shown as an upgrade requirement.
- Bun: 6 passed, 5 skipped; Python: 13 passed. Total offline: 1,381 passed, 19 skipped, zero failed on final runs.
- Synthetic owner/member browser scenarios passed requested Trends two-month chart, endpoint/code error, Alerts acknowledgment/read-back at desktop and 390px. Fixtures do not prove actual permissions/persistence. Broader original browser script reached 25 milestones then failed an unrelated coder enterprise-navigation assertion; unrelated code was not changed.
- Genuine Summit owner read, historical-month restoration, exact original error/message, real Gmail/Outlook/Apple Mail rendering remain unverified.
- No SQL/data/settings/keys/AI/audit-engine/RLS/golden/publication changes or email sends.