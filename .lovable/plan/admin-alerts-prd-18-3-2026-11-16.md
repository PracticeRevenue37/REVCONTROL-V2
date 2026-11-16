# Admin alerts — PRD 18.3

## Existing gaps
- Real uploads are OFF.
- The database's `claim_ops_alert` already enforces a one-hour wait atomically, but server senders append daily/issue keys and pre-check their existence. A separate hourly mail loop bypasses that claim entirely. These paths do not meet one email per alert type per hour.
- Failed-run mail overlaps engine-failure notifications; current CRM detection waits for more than three failures.
- The exclusion detector includes confirmed matches and historical unresolved backlog, rather than only new possible matches.
- QA age is measured from audit creation, not actual QA queue entry. No reliable QA-entry timestamp exists. The 30-minute pending-visit inactivity condition is missing.
- The 13 November proposal is unapplied and uses a per-issue daily limit; do not install it for this request.

## Requested behavior
Reuse the existing alert foundation, email layout, internal-admin recipient lookup and hourly maintenance. No new schedule or redesigned page.

| Alert type | Condition |
|---|---|
| Failed audit run | A run is failed; engine retries alone are not failed runs. |
| Reference refresh failed | LEIE, SAM or fee-schedule refresh failed; previous active data remains untouched. |
| Reference refresh overdue | LEIE, SAM or fee-schedule due status is overdue under existing deadlines. |
| CRM sync failure | At least one failed synchronization; no three-failure minimum. |
| New possible exclusion match | Newly recorded, uncleared possible match; do not email old backlog on activation. |
| Tier 2 QA overdue | Uncompleted QA entry older than two business days, measured from actual entry. |
| Tier 2 worker inactive | Pending runnable Tier 2 work with no visit claim/completion activity for 30 minutes. |

Failed and overdue references are separate alert types, so each has its own hourly slot.

### Hourly and privacy rules
- One global rolling 60-minute slot per alert type, shared across practices, individual issues, immediate emitters and hourly reconciliation; one queued email per eligible internal admin in that slot. Different issues must not bypass the cap. Optional Slack shares the claimed slot.
- Claim and outbox enqueue commit together. Failed enqueue rolls back the claim so the alert is not silently lost. Retrying the same outbox item remains the existing delivery behavior, not a new alert.
- Recipients must be active internal admins only, never practices, coders or sales. Messages contain fixed wording and numeric counts only: no patient/provider names, claim identifiers, chart text, raw errors or dollar amounts.
- Preserve hash-chained alert logging, existing delivery allowlists and unrelated alert types. Do not change the daily audit-integrity verification cadence.

## Implementation
1. Prepare `docs/reviews/2026-11-16-admin-alerts/fix.sql` and `undo.sql`, outside migration folders. Capture exact live function definitions/permissions for undo and include drift checks. Show both in full before any application.
2. Reuse `ops_alert_state` and `email_outbox`; propose one transactional, service-only publisher and narrowly scoped aggregate detector. Consolidate the targeted SQL engine-failure emitter and server/hourly senders through the same type key. The existing general claim function remains usable for unrelated daily maintenance.
3. Propose future QA-entry and pending-entry timestamps on `sample_encounters`, maintained by small status-transition triggers. Do not invent historical ages or rewrite prior records. New-match activation cutoff prevents a historical flood. Unknown existing ages remain explicitly unknown until reliable transition evidence exists.
4. Use existing `ref_due_status` deadlines and recorded refresh results; activity uses pending-entry, claim and saved-review times, not unrelated Tier 1 work. Business-day age counts elapsed UTC weekday time, excluding weekends; no unprovided holiday calendar.
5. Add an organisation-aware Product switch default OFF for the extended alerts. Nothing is enabled automatically; cap/privacy corrections apply to existing senders once the reviewed foundation and preview code are ready.
6. Pages: no redesign. Existing Control Center alert feed reuses count-only detector results after the database proposal is approved. Existing settings/switch surfaces remain in place.

## Tests and acceptance
- Offline tests: each listed condition; one CRM failure; possible versus confirmed/cleared exclusions; no historical catch-up flood; exactly two versus over two business days and weekend boundaries; exactly 30 versus over 30 minutes; worker claim/completion resets inactivity.
- Cap tests: same type/different issues/practices, parallel callers, less than 60 minutes, exactly 60 minutes, UTC day rollover; no duplicate targeted sender path.
- Privacy/recipient tests: malicious synthetic patient fields never enter messages; only active internal admins; missing recipients and enqueue errors do not falsely claim delivery; hash-chain logging preserved.
- Separate synthetic database acceptance: functions/triggers, transaction rollback, concurrency, per-role access matrix and outbox readback. Never create test rows in the live database. If the isolated test setup fails, stop database work and report the blocker.
- Existing email retries may deliver duplicates after uncertain provider responses; a queue cap is not an exactly-once inbox guarantee.

## Approval boundaries
This approval authorizes preview code and SQL/undo preparation only. Database application still requires the requested full SQL review, backup confirmation and a separate go, after isolated acceptance. No schedule changes, emails sent, feature activation, engine/math/ledger/report changes or publication.

The existing one-hour maintenance runs 24 times daily. Reusing it adds no schedule; threshold alerts may appear up to about one hour after crossing the threshold. Immediate existing event paths can alert sooner. The inactivity alert reports the problem; it does not wake or retry visits.