# Backend hand-off (items from the 30-item fix list)

Apply in numeric order on a **test** project first. None of these change an audit-engine calculation, rule or threshold.
Every new function checks the caller's own practice (`my_org_id()` / `auth.uid()`) and new tables have row-level security.

| File                                 | Items      | What it does                                                                                                                                                                                                           | Roll back                                                                           |
| ------------------------------------ | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| 001_provider_count_range.sql         | 10         | Adds `organizations.provider_count_range`, copies old numbers into ranges, marks `provider_count` deprecated. Update `handle_new_signup()` to save the field the form already sends.                                   | `ALTER TABLE organizations DROP COLUMN provider_count_range;`                       |
| 002_session_idle_and_last_seen.sql   | 2, 3       | `session_activity` table + `security_touch_session()` (writes max every 5 min) + `security_session_idle_ok()` (60 min practice / 15 min staff). Wire into `security_active_sessions()` and `security_session_valid()`. | Drop the two functions and the table; restore old `security_session_valid()`.       |
| 003_email_change_notice.sql          | 4          | Notice to the old address on email change. Also turn on "secure email change" in auth settings.                                                                                                                        | `DROP TRIGGER on_email_changed ON auth.users; DROP FUNCTION notify_email_change();` |
| 004_runs_superseded_and_estimate.sql | 7, 8       | `audit_runs.superseded_by`, trigger + backfill. Notes for in-review estimate display.                                                                                                                                  | Drop trigger, function, column.                                                     |
| 005_review_overdue_alert.sql         | 9          | `alert_overdue_reviews()` for reviews over 1 business day; call it from daily-jobs.                                                                                                                                    | Drop the two functions.                                                             |
| 006_file_duplicates_remove_type.sql  | 17, 18, 19 | File hash column, `find_duplicate_file()`, `owner_remove_file()` (logged), `allowed_upload_name()` for register_file + storage policy.                                                                                 | Drop functions, index and the two columns.                                          |
| 007_notification_prefs_and_roles.sql | 20, 21     | `notification_preferences` table, `owner_set_member_role()` (logged, keeps at least one owner).                                                                                                                        | Drop the table and function.                                                        |

## App wiring still needed after applying

- Upload: compute SHA-256 in the browser, call `find_duplicate_file` before upload, ask "Replace the old file?", then `owner_remove_file` the old one. Send the hash to `register_file`.
- Upload list: "Remove" button for owners calling `owner_remove_file`.
- Audits list / dashboard: show `$X (in review)` for in-review runs; hide `superseded_by IS NOT NULL` runs or label them "Superseded".
- Settings → Notifications and Team & roles: read/write the new table / call `owner_set_member_role`.
- Activity: call `security_touch_session()` from the app's 15-second activity check (it throttles itself).

## How to test

1. Sign up choosing "6-10" → `provider_count_range = '6-10'`.
2. Leave a practice session idle 61 min → `security_session_valid()` returns false; staff after 15 min.
3. Stay active 10 min → `last_seen` updates at most twice.
4. Change email → old address gets a notice; email changes only after confirmation.
5. Finish two Tier 1 runs for the same period → older has `superseded_by` set.
6. Put a run in `qa_pending` 2 business days ago → `alert_overdue_reviews()` returns 1, and 0 on a second call's email (deduped).
7. Upload the same file twice → `find_duplicate_file` returns the first id. Owner removes it before a run → OK and audit log row; after a run → error. Member → refused. Register `x.exe` → refused.
8. Turn "Report ready" off → no report-ready email queued. Owner changes a member to owner → logged; last owner demoting self → refused; a member calling it → refused.
