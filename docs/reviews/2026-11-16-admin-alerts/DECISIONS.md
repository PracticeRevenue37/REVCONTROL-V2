# Admin alerts — review decisions for the next version (17 Nov 2026)

Status: v1 SQL (`fix.sql`/`undo.sql`) **not approved**; do not apply. Preview code reverted to the last published version; the v1 code is kept in `preview-code/` for reference.

Decisions for v2:

1. **No off switch on any alert admins get today.** Nothing that sends today may stop. Only genuinely new alert types may sit behind `admin_alerts_extended`.
2. **Keep `audit_alert_engine_problem` exactly as it is** (no CREATE OR REPLACE). Drop `failed_audit_run` from the hourly counts so failed runs are not alerted twice.
3. **Event alerts** — reference reload failures, CRM sync failures, new exclusion matches: count only events after the later of (a) the last email sent for that type and (b) the time the SQL is applied. At most one email per type per hour.
4. **Standing alerts** — QA older than 2 business days, exclusion matches awaiting review, reference overdue, deletion requests: at most one email per type per day while the condition lasts. **Tier 2 worker inactive stays hourly.**
5. **Reference alerts cover every dataset**, not only LEIE, SAM and MPFS. **Exclusion alerts include possible and confirmed matches.**
6. **QA rows from before the change** (no `alert_qa_entered_at`): fall back to the run's created time, as today.
7. **Messages keep short details** — dataset or practice name, and counts — never patient data.

Carry-over from the 17 Nov review: every new function REVOKE EXECUTE FROM PUBLIC, anon, authenticated, sandbox_exec, then GRANT only to service_role; replaced existing functions keep their current grants.
