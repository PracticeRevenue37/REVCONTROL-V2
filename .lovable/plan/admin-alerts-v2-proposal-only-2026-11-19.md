# Admin alerts v2 — proposal only

Save the full SQL, undo, updated preview-only code and tests, and a complete alert/message table under `docs/reviews/2026-11-16-admin-alerts/v2/`. Keep v1 intact. No app pages, running code, database, schedules, switches, recipients or publication will change.

- **Keep existing alerts on.** Leave `audit_alert_engine_problem` byte-for-byte unchanged and remove its duplicate from hourly counts. Keep failed runs visible in Admin. Only the new-match event email and Tier 2 inactivity will default OFF behind `admin_alerts_extended`; existing exclusion-review reminders stay on.
- **Use the v2 timing rules.** Reference reload failures, CRM sync failures and new exclusion matches use a post-install event window and a rolling hourly cap. Before queuing another batch, check the last successfully sent email and any outstanding delivery. QA older than two business days, exclusions awaiting review, overdue references and deletion requests use a daily cap while the condition persists. Tier 2 inactivity remains hourly. Leave unrelated alert timing unchanged in this proposal.
- **Keep messages useful and private.** Cover all reference datasets and both possible and confirmed exclusion matches. Include short dataset or practice details and counts, not patient data. Use run creation for older QA rows without a saved QA-entry time.

## Technical details and checks

- No new tables or pages planned. Reuse the existing alert state, outbox and schedule; propose only the necessary QA/worker timestamps and database functions. Give new functions service-role-only access and preserve grants on replaced functions. Provide guarded undo that preserves existing email and audit evidence.
- Use synthetic tests for switch defaults, pre-install suppression, event/standing caps, historical QA fallback, full reference coverage, both exclusion statuses, role access and preserved legacy senders. Run offline tests; do not substitute the live database for isolated acceptance. Paste both complete SQL files and list each type’s status, category, cap and admin message in the review.
