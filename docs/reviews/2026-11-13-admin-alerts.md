# Eight admin alerts — stopped at SQL review

No application code, database data/schema, schedules, email, AI, reports, ledger or publication changed. Real uploads were checked OFF. SQL is in `2026-11-13-admin-alerts.sql`; it is not installed and is outside migration folders.

## Why code-only cannot fully meet the request

The installed claim function allows reclaim after an hour. Server helpers pre-check a dated key, but this is not an atomic daily guarantee. Hourly email, immediate server alerts and SQL engine alerts also use different keys. The Control Center has no shared eight-alert feed. Actual QA entry time is not stored.

## Where each condition is raised today and proposed consolidation

| Condition | Current source | Required change |
|---|---|---|
| Failed audit run | SQL `audit_alert_engine_problem`; `admin_alerts_for_job`; health snapshot | Shared publisher keyed by run UUID; remove overlapping sends. Hourly failed-run reconciliation covers failed non-engine steps too. |
| Failed reference refresh, any dataset | `reference-worker.server.ts`; LEIE manual catch in `refresh-reference.server.ts`; SQL `ref_datasets` detector | Use a failed reload UUID, or hash(dataset + attempt/start) for loaders without reload rows; detect every registered loader failure, not just three dataset catches. |
| Overdue reference data | SQL `ref_due_status`; SQL alert detector; shared health rules | Per-dataset hash key, same publisher; reconcile every hourly run until resolved. |
| CRM sync failure | SQL alert detector, only after more than three failures/hour | Reconcile every failed `crm_sync_log` row, keyed by numeric row ID, even one failure. No request/response prose. |
| New exclusion match | SQL unresolved backlog detector | Detect newly inserted/transitioned uncleared possible or confirmed matches; key by check UUID, preserve clearance behavior. Reconcile rather than email all historical backlog on deployment. |
| QA item older than two business days | SQL detector using audit creation date | New `qa_entered_at` trigger; hourly calculation from actual queue entry, excluding weekends in UTC. Existing queue ages remain unknown, not invented. |
| Chart review AI unavailable | `chart-review.server.ts` alerts only on preflight pause | Raise after a visit becomes final `ai_failed`, keyed by encounter UUID; retries one/two must not raise it. Keep preflight outage alert distinct. |
| Email delivery failure | `send-email.server.ts` updates outbox; BAA failure has separate alert; health needs five samples | Raise on each failed ordinary outbox item using numeric ID; first failure qualifies. For failed admin-alert mail, use the original issue rather than create child alerts indefinitely. |

## Shared SQL proposal

All eight use a new immutable `(kind, issue_key, utc_day)` alert record, admin-only reads, service-only publisher, fixed patient-free wording, and one transactional outbox enqueue per admin. No patient/provider identifiers, names, chart text, email body, raw errors or dollar amounts become alert messages. Internal keys are omitted from the visible feed and email body.

SQL includes the shared table/publisher, real QA-entry timestamp and trigger, and consolidation of the SQL-side final engine-failure alert. **It is a foundation, not a completed rollout.** The subsequent code must stop the duplicate targeted hourly/health/immediate senders and explicitly supply/render the Control Center feed. Existing unrelated alert kinds remain unchanged. No new secret required.

## Meaning and limitations

- One issue = audit run, failed refresh attempt, overdue dataset, failed CRM row, new match, QA encounter, final unavailable encounter, or failed outbox item.
- At most one recorded alert and queued email per administrator/issue/UTC day. Successful exactly-once inbox delivery cannot be guaranteed by outbox uniqueness, particularly while the email service is failing.
- If an alert email fails, the same Control Center alert must remain visible with delivery-failed status; retry its existing outbox item, not generate nested alert mail. A second working email service is not configured by this proposal.
- Business days mean UTC weekdays, not an unprovided holiday calendar. Exact >2-day boundary and weekend behavior require synthetic tests before approval.
- No historical QA-entry backfill is proposed: run creation and coder-start times are not trustworthy substitutes. Historical new-match catch-up needs an explicit deployment cutoff, not a flood of backlog alerts.
- Existing `claim_ops_alert` stays unchanged for audit-chain verification and unrelated callers.
- Applied SQL emitter replacement requires preserving its exact definition/ACL for undo; capture at application time. Do not delete alert evidence on rollback.

## Tests

Existing safe local tests: `tests/alert-grouping.test.ts` (2) and `tests/observability.test.ts` (17): **19 passed, 0 failed**. They verify existing behavior only, not this proposal. The full suite was not run because application code was not changed.

Required new tests after approval: one concrete rule test for each of the eight conditions; concurrent same-issue claim; distinct issues same day; UTC midnight rollover; rollback when any recipient enqueue fails; fixed messages despite synthetic patient fields; QA exactly two vs more than two weekdays and weekends; chart attempts one/two vs terminal three; single CRM/email failure; cleared/repeated vs newly created match; all registered reference datasets; admin/practice/coder/sales/anon isolation matrix; no nested alert-email failures. End-to-end synthetic Control Center and outbox readback is required in the separate test setup, not live.

**Stopped:** no new implementation tests added or database tests run. Backup confirmation, separate SQL approval and disposable test environment are still required. Do not apply this SQL or publish just to try it.