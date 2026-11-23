# Trends/Alerts investigation — 23 November 2026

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
None applied. No guarded proposal yet: the exact failing request is unknown, and changing a permission or publication gate speculatively would broaden access without evidence. When the diagnostic from the real owner arrives, any necessary SQL must include current md5 guards, postchecks and exact undo, and remain unapplied pending backup/go.

## Checks and limitations
- Full Vitest rerun: 1,362 passed, 14 skipped; initial default-5s run had one existing email-import timeout, resolved by 15s test timeout, no test code weakened.
- Bun: 6 passed, 5 skipped; Python: 13 passed. Total offline: 1,381 passed, 19 skipped, zero failed on final runs.
- Synthetic owner/member browser scenarios passed requested Trends two-month chart, endpoint/code error, Alerts acknowledgment/read-back at desktop and 390px. Fixtures do not prove actual permissions/persistence. Broader original browser script reached 25 milestones then failed an unrelated coder enterprise-navigation assertion; unrelated code was not changed.
- Genuine Summit owner read, historical-month restoration, exact original error/message, real Gmail/Outlook/Apple Mail rendering remain unverified.
- No SQL/data/settings/keys/AI/audit-engine/RLS/golden/publication changes or email sends.