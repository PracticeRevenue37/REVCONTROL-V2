# Revlens separate test-copy plan

**Planning only.** Full safety inventory/checklist saved in `docs/test-copy/PLAN.md`. No remix, code, database, secret, schedule or setting has been changed. Main real uploads were read OFF.

## Checklist — in the new copy only

1. **disable schedules** before opening the app, adding secrets, signing up, seeding or publishing. List all copy jobs and pause by verified **copy-local IDs**; verify zero active jobs, no running calls and empty pending HTTP/queue work. A pause does not cancel an in-flight call. If isolation fails, STOP database work; never use live as fallback.
2. Verify browser/server/auth/storage/runner all point to the same **new backend**, not Main. Confirm no application records, auth users, storage objects or queued messages. Keep copy unpublished/private; do not reconnect production Git, domain, mail or Zoho. Turn optional history/Files copying OFF to avoid old attachments/backups.
3. Contain outbound calls before first use. Copied SQL `call_app_job` contains a fixed original-app URL. Pausing cron alone cannot stop immediate/manual wakes. Prepare separately approved copy-only caller neutralization/rebinding with undo and tests; no enqueue until it targets only the copy. Browser blocking is not server/SQL network isolation. Use a network-disabled disposable SQL database if Cloud cannot provide that boundary.
4. Set server/browser staging environment and copy-only base URLs; unset APP_ENV means production. Verify auth redirects/banner. Keep `uploads.accept_real=false`, use existing TEST-practice upload eligibility. Configure copy-only staging marker after SQL approval.
5. Refill only fresh test salts/encryption and copy-generated bindings. Keep mail/CRM/analytics/webhooks disconnected; verify a captured **Auth** inbox before signup. App email allowlist does not control Auth mail.
6. Review missing bootstrap records: schema-only remix omits settings, rules/references, plan limits, prompt rows, BAA versions and private key/cron rows. Prepare explicit source/synthetic/public-reference bootstrap, never live data/export. No wholesale migration replay onto copied schema.
7. Before copy database changes: copy backup, confirmation, full SQL/undo, then separate go. This plan authorizes no execution, ledger/RLS correction, capacity upgrade or AI charge.
8. Generate synthetic files in a fresh private run folder; create fresh TEST practices A/B, ledger, Upload Lab, retention and 20 distinct load practices plus internal TEST staff. Genuine accounts, normal verification, MFA and current BAA; no Summit IDs/data.
9. Supply exhaustive permission fixtures, independent outbound evidence and run-scoped cleanup. Run ledger baseline/fix/undo, all-role RLS, genuine E2E, local and hosted 100,000-line timings, 20-practice load, retention boundaries/holds. Keep schedules OFF; drive only verified copy-local workers. Any required scheduler needs separate approval.
10. Stop on failures; no blind retry of enqueued work. Save counts/timings/hash evidence without secrets/PHI. Cleanup only this run, verify no leftovers; leave schedules/outbound OFF.

## 1. Remix behavior — official documentation

Source: https://docs.lovable.dev/features/projects/remix, checked 16 November 2026.

| Item | What carries over |
|---|---|
| Code/server functions/routes | Snapshot code copies; preview executes current server code; public app deploys only on Publish. No later synchronization. |
| Database | Own built-in backend, copied schema/functions/triggers, **no app records or users**. Empty tables, not empty schema. Verify actual pairing before use. |
| Migrations | Direct schema copy, not replay; docs say copied migration files removed. Treatment of custom archival folders is unspecified; inspect/preserve reviewed source separately. |
| Storage | Bucket settings/policies copy; stored files do not. Project/bundled files differ from storage objects. |
| Secrets | Added names copy, values do not; generated API keys are new. Verify managed keys rather than assume absent. |
| Schedules | Not copied; inspect pg_cron anyway. Functions/triggers/manual calls remain and SQL replay can recreate jobs. |
| Edge functions | Code copies; normally deployed during remix creation. Active Revlens workers are in-process server code; do not deploy archived duplicate workers. |
| Cloud/Auth settings | Selected sign-in settings, not all; verify redirects/CAPTCHA/senders/SSO. Data-backed app settings do not copy. |
| Connections | Git/connectors/custom domains/collaborators/publish state do not copy. History/Files depend on selected options. |

## 2. Complete discovered schedule inventory

**Seven active Main jobs**, read-only; none paused. Times UTC.

| Job | Schedule | Source/work | Copy containment |
|---|---|---|---|
| audit-worker | every minute | Canonical 0030; queue + Tier 2 tick + reference progress; fixed original-app caller | Pause AND fix copy caller before any immediate wake |
| connectors-nightly | 02:15 daily | Canonical 0041; fixed caller, pull/register/parse | Pause, no connections/credentials |
| monitoring-review-reminders | 13:00 weekdays | Canonical 0045; SQL queues admin mail, no direct HTTP | Pause, no delivery credentials |
| daily-sam | 15:30 daily | Canonical 0048; fixed caller, SAM reserve/worker | Pause, no key/pending reloads |
| rcm-hourly | minute 17 hourly | Live job, no current literal creation; email/CRM/ads/resume/monitoring/alerts/recovery/held retention | Pause; isolate all branches before deliberate use |
| rcm-monthly-leie | day 3 at 07:00 | Live job; OIG download/stage then minute worker | Pause; no reload networking |
| staff-mfa-check | minute 23 hourly | Live job; related MFA-check SQL exists; exact live stored command unverified | Pause; inspect command before deliberate test |

Safe metadata does not expose individual job commands. Current migration helper and live function classification confirm an absolute **original project-app** destination, not necessarily its canonical public hostname; treat it as live. No tokens were read.

Copy-only proposed pause uses `cron.alter_job` with listed copy IDs after approval; re-list to verify. Do not hand-author managed HTTP scheduling SQL. For SQL replay, deny network **before** replay and pause at each schedule-creating step.

Legacy folder also creates `rcm-every-5-min` (*/5), hourly/monthly and audit-worker through old callers; never replay it. Five-minute job is absent from current live inventory.

Non-cron workers: pgmq `audit_jobs`/prepare→engines→scoring→narrative→publish; chart review direct/resume; upload parse queue; reference leases/imports; email/CRM/conversion outboxes; monitoring/recovery sweeps; on-demand PHI rekey/admin retry/booking/invites. Enterprise outbound webhooks currently fail OFF.

**Discrepancy requiring a decision before correction:** installed Tier 1 worker claims up to **5 jobs in parallel**, unlike standing one-job rule. Financial denial FK still CASCADE vs requested RESTRICT; alert dedupe daily vs requested hourly. All unchanged; do not silently fix to make tests green.

## 3. Other live/outbound risks

- Live base URL in environment templates and sitemap/robots; backend clients must be re-paired. Original IDs in test **deny lists** are safeguards, not outbound destinations.
- Booking SQL **0164 hardcodes real team Gmail recipient**. Empty providers/allowlist suppress delivery; genuine booking-mail E2E needs separately approved test-recipient/sink arrangement. Support mailto/company site links can contact real people.
- Gmail/Resend gateway/Postmark, hosted Auth sender, OAuth/SSO, Zoho gateway; keep unlinked. Signup/invites and publication/hooks can queue/send without cron.
- Managed Guide AI may already work with a regenerated key; direct Anthropic handles Tier 2/summary. No AI calls without approval/budget.
- Turnstile contacts Cloudflare; preview/dev test keys do not automatically apply to published staging hostname.
- Sentry/Slack/GTM/Meta/GA4: unset and deny outbound. NPPES/PECOS/OIG/CMS reads need no private key; SAM uses one. Synthetic cache/reference fixtures or explicit official-read approval required.
- Clearinghouse/FHIR pending stubs and copy connector-drop storage; no real source credentials/subscriber URLs. Shared CDN assets/fonts are outbound reads too, not live database access.

## 4. Secret/config names only

**Fresh test essentials:** PHI_KEY, PHI_SALT, SIGNUP_IP_SALT; APP_ENV, APP_BASE_URL, STAGING_EMAIL_ALLOWLIST; VITE_APP_ENV, VITE_APP_BASE_URL; copy-generated SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY. Optional STAGING_TEST_PASSWORD, PHI_KEY_ID. Inventory managed LOVABLE_API_KEY/LOVABLE_CRON_SECRET; never copy original private cron row.

**Keep empty/disconnected:** GOOGLE_MAIL_API_KEY, RESEND_API_KEY, POSTMARK_SERVER_TOKEN, ZOHO_CRM_API_KEY, BOOKING_WEBHOOK_SECRET, SLACK_WEBHOOK_URL, SENTRY_DSN, SAM_API_KEY, ANTHROPIC_API_KEY, ANTHROPIC_BASE_URL, AVAILITY_CLIENT_ID, AVAILITY_CLIENT_SECRET, CLEARINGHOUSE_VENDOR, META_PIXEL_ID, META_CAPI_TOKEN, GA4_MEASUREMENT_ID, GA4_API_SECRET, VITE_GTM_ID, VITE_BOOKING_URL, PHI_KEYS_PREVIOUS; production EMAIL_PROVIDER/EMAIL_FROM/EMAIL_FROM_ADDRESS/EMAIL_FROM_NAME/EMAIL_REPLY_TO. Empty EMAIL_PROVIDER alone is not an off switch.

**Private runner:** TEST_APP_URL, TEST_SUPABASE_URL, TEST_APP_BACKEND_URL, TEST_PROJECT_IS_DISPOSABLE, TEST_PUBLISHABLE_KEY, TEST_SUPABASE_SERVICE_KEY, TEST_DB_URL, TEST_JOURNEY_FIXTURES, TEST_JOURNEY_RESULTS; STAGING_APP_URL, STAGING_SUPABASE_URL, STAGING_PUBLISHABLE_KEY, STAGING_EMAIL_INBOX_DIR, STAGING_CLEANUP_SCRIPT.

Cloud user cannot retrieve service-role key/database password. Existing private SQL runners may require a separate owned disposable database; Remix alone does not establish usable credentials. No live-key workaround.

Only after separate approval: test Turnstile pair; captured test mail provider + narrow allowlist; direct Anthropic test key/agreements/budget. Existing app has no local SMTP sink implemented; Auth inbox is separate. Missing actual AI/mail means genuine E2E BLOCKED, not pass.

## 5. Synthetic fixtures and tests

- Generate with `tools/generate_synthetic_data.py`: 837P, 835, charge/payment CSV, A/R and optional fees/denials/CPT/staff/LEIE; expected answers never uploaded. Use X12 or matching CSV pair, deliberate overlap/replay separately.
- Roles: A/B owner/member, assigned/unassigned coder, sales/admin/anon, invalid-session/deactivated/MFA variants; enterprise group/partner admins/members/outsiders via existing memberships. Existing Seed creates five roles/240 claims, auto-confirms and resets old seed orgs; insufficient for normal signup/all-role acceptance.
- Ledger: approved copy-only fix/undo; correct category/period reconciliation, 835 evidence, preserved shared contributions/report hashes; second sync adds **0**. Do not force ledger total to report total.
- RLS: existing matrix + exhaustive valid-positive manifest, every table/bucket/RPC/overload; local network-isolated negative control. No weakened Main policies.
- E2E: real captured verification, current BAA, MFA, uploads/report/PDF, eligible AI findings/QA and test booking; interception alone is not persistence acceptance.
- Exactly **100,000 lines**: existing synthetic-load-data + parser benchmark, then separate hosted ingestion/counts/report timings. Respect **50 MiB** cap. Local parser timing is not hosted ingestion. No invented speed threshold.
- Load: 20 distinct practices, actual queue/terminal/published readback; 45-minute harness timeout, separately report under-30-minute product target. Concurrency discrepancy unresolved.
- Retention: TEST orgs normally excluded; first prove exclusion/holds. Production-like boundary fixtures require explicit approval in network-disabled disposable DB. Current purge holds/returns 0: destructive retention acceptance BLOCKED until approved lifecycle SQL. Check greatest-clock boundaries, active work, report states, legal holds, storage failures and financial evidence.
- Historic golden remains **130/$861.02**; requires verified database date **2026-09-15**, otherwise BLOCKED, not rewritten.

**Not executed:** tests, SQL, sends, AI, remix or deployment. Open blockers: isolated access/egress, bootstrap, inbox, full fixtures, cleanup, clock and behavioral approvals. Full details remain in the requested plan document.
