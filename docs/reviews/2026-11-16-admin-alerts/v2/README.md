# Admin alerts v2 — review only

**Not installed or published.** This folder contains the full proposed SQL, its undo, and `.saved` replacement files with tests. No runtime imports point here. The unpublished proposal adds no tables, schedule, secret, or recipient changes. Its **On/Off** column describes behavior if installed, not the actual current app.

## Alert inventory

One batch sends one copy per distinct recipient from the existing Admin list. The 1-hour and 24-hour caps below are rolling, global per type, including optional Slack dispatch. For event types the window starts after the later of installation and the most recent successful outbox send for that type. An unsent, retryable batch also blocks another batch. Provider retries can still duplicate an individual delivery. Details in new messages are bounded to three dataset/practice labels; `N` is the complete count.

| Type | On/off after installation | Event/standing | Email cap | Message admins see |
|---|---|---|---|---|
| Reference reload failures | On | Event | 1/hour | Reference reload failures: N (dataset: count). |
| CRM sync failures | On | Event | 1/hour | CRM sync failures: N (practice: count). |
| New exclusion matches | Off by default; extended switch per practice | Event | 1/hour | New possible or confirmed exclusion matches: N (practice: count). |
| Exclusions awaiting review | On | Standing | 1/24 hours | Possible or confirmed exclusion matches awaiting review: N (practice: count). |
| Tier 2 QA overdue | On | Standing | 1/24 hours | Tier 2 encounters in QA for more than 2 business days: N (practice: count). |
| References overdue | On | Standing | 1/24 hours | Overdue reference datasets: N (dataset: count). |
| Deletion requests | On | Standing | 1/24 hours | Deletion requests awaiting review: N (practice: count). |
| Tier 2 worker inactive | Off by default; extended switch per practice | Standing | 1/hour | Tier 2 runs with pending visits and no worker activity for 30 minutes: N (practice: count). |
| Audit engine exceeded five minutes or failed | On, unchanged | Event | One retry and one final message per run, using existing dedupe keys | Audit check “[check]” went past its 5-minute limit or failed on audit [run]. It is being retried once automatically. / Its retry also failed, so the audit was marked failed. Re-run the check from Admin. |
| Duplicate hourly failed-run / failed-job email | Off; superseded by the unchanged engine notice | Event | None | No separate email. Admin still shows “[practice] audit run failed ([run]).” |
| Queue delayed | On, unchanged | Standing | 1 per UTC day | N audit job(s) have been waiting more than 15 minutes. |
| Low email delivery | On, unchanged | Standing | 1 per UTC day | Email delivery was N% in the last 24 hours (below 90%). |
| Signed BAA PDF not delivered | On, unchanged | Event | 1 per outbox item per UTC day | BAA email [outbox ID] was not sent: [fixed code]. Verify the stored signed PDF before retrying. |
| Near daily email limit | On, unchanged | Standing | 1 per UTC day | N emails were sent in the last 24 hours (warning at 400; Gmail allows about 500 a day). |
| Repeated failed sign-ins | On, unchanged | Standing | 1 per UTC day | One account had N failed sign-ins in the last hour. |
| Staff failed sign-ins | On, unchanged | Event | Once per account attempt window on the fifth failure | A staff account had 5 wrong sign-in attempts. Review it in Admin security. |
| Shared network sign-in pause | On, unchanged | Event | Once per qualifying pause, keyed by network, window and count | One network reached the shared wrong-attempt limit and is paused. Review it in Admin security. |
| Staff MFA removal blocked | On, unchanged | Event reminder | 1 per UTC day while an event is in the seven-day lookback | Staff MFA removal blocked: [staff name or “staff user”] (signed out everywhere, must set up again). |
| AI service errors | On, unchanged | Standing | 1 per UTC day | The AI service returned N error(s) in the last hour. |
| Tier 2 review paused | On, unchanged | Event | 1 per UTC day | Chart review paused — AI unavailable ([fixed code]). Waiting reviews resume automatically once the AI check passes. |
| AI model retiring | On, unchanged | Standing | 1 per UTC day | AI model [model] ([tasks]) retires / was retired on [date]; activate a prompt version with a supported model. |
| SAM.gov key missing or rejected | On, unchanged | Standing | 1 per UTC day | The SAM.gov API key is not set, so the daily SAM exclusions list cannot reload. / SAM.gov rejected the API key. Renew the key at SAM.gov and replace SAM_API_KEY; the last loaded SAM list is still in use. |
| Audit-log integrity check failed | On, unchanged | Standing | 1 per UTC day | The audit log hash chain failed verification at entry [entry] after N valid entries. |
| Missing audit queue entry | On; Admin only | Standing | No email from this feed | N audit engine(s) waiting over 15 minutes with no queue entry. |
| Missing audit queue entry recovered | On; Admin only | Event | No email from this feed | Missing audit queue entry recovered; check audit progress. |
| Upload processing timeout | On; Admin only | Event | No email from this feed | Upload processing exceeded 10 minutes; please upload again. |
| Monthly monitoring has no data | On, unchanged where monitoring runs | Event | 1 per practice and monitored month | A monitoring practice has no claims for [month], so no monthly audit was created. |
| Monthly monitoring held | On, unchanged where monitoring runs | Event | 1 per held run | A monthly audit was held for staff review instead of publishing automatically. The reason is shown in the review queue. |
| Monthly monitoring hold reminder | On, unchanged where monitoring runs | Standing | 1 per held run after more than two business days | A monthly audit has been waiting for staff review for more than 2 business days. The practice will not see it until it is published. |
| New practice signup notice | On, unchanged | Event | 1 per signup | A new practice just created an account. Details are in the admin portal. |

Existing account-holder emails and ordinary transactional emails are not Admin alerts and are not changed. Staff-only sandbox test alerts keep separate UTC-day keys and are refused in production.

## Review and later installation

- Preserve the old job lookup unchanged for pre-install code fallback and unrelated notices. `admin_alerts()` keeps all nine current job kinds and the three existing Admin-only notices; v2 summaries are additive until their coverage is verified. This can show legacy and summary entries together, but unknown historical transitions cannot make a visible alert disappear. Its grants are unchanged.
- For reference reloads, recorded failed transitions cover every dataset and ICD-10 releases; the existing immediate callers can also record an otherwise unrecorded failure. A same-dataset callback within five minutes of a recorded failure is treated as the same incident. References overdue use the existing due-date logic without a dataset filter. A dataset with no configured cadence has no recurring deadline once initially loaded.
- Historical QA rows use the run creation date and the existing weekday-date test; new QA entries use 48 weekday hours. Tier 2 inactivity uses tracked pending-entry and claim/completion times; old pending entries with no known entry time are not treated as stalled.
- The outbox cap serializes by type, and checks matching legacy rows too. The preview code must be coordinated with SQL: installing SQL before rolling out the saved callers leaves the old email senders active; the updated code falls back on a missing v2 function. Keep both hourly and minute jobs, the current Admin recipient lookup, the existing delivery service and the unchanged engine emitter. PostgREST schema/cache handoff and old invocations in flight need a staging rehearsal.
- Undo restores the captured Admin feed and removes the v2 triggers/functions/index; it preserves three timestamp columns, install and claim metadata, and audit/outbox evidence. Roll app changes back in coordination. Undo cannot recall emails or reapply this unchanged SQL over retained columns/state.
- Review before application: SQL must run in isolated staging with no provider delivery. Check exact permissions, both exclusion-status fixtures, extended OFF/ON and tenant rollout, no backfill, QA and cap boundaries, concurrent publishing, enqueue error rollback, late provider attempts, existing engine notices, Admin display and rollback. Audit-log write contention on new event triggers should be measured. Unrelated alert families still use their current daily/issue-based timing, not the older general hourly policy.

## Verification

22 saved-code tests passed in a temporary copy. The unchanged app’s offline Vitest suite: 1,210 passed, 14 skipped, 0 failed. Local isolated database initialization stopped because the required non-root account was unavailable. No SQL execution, hosted acceptance, provider email, Slack or publication; do not use this as migration approval.
