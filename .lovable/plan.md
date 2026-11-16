# Revlens isolated test-copy plan

16 November 2026. **Planning only: nothing below has been executed.**

## Step-by-step checklist for the copy

- [ ] **disable schedules** — first action in the new copy, before opening its app, signing up, adding secrets, seeding, replaying SQL or publishing. List every job using the schedule-list tool; pause each discovered job using its **copy-local** ID. If there are none, retain that evidence. Never reuse Main's IDs. Verify zero active jobs, no running invocations, and empty pending HTTP/queue work. Pausing prevents future ticks; it does not cancel already-running calls. If the copy cannot be proved independent, STOP all database work: never fall back to live.
- [ ] Verify the copy's browser client, generated server client, auth, storage and test runner all resolve to the **same new backend**, different from Main. Confirm zero application records, auth users, storage objects and queued messages. Record only redacted target pairing. Keep the copy unpublished/private; do not connect the production Git repository, custom domain, CRM or mail connectors. Leave history/Files copying OFF to avoid carrying old attachments/exports; retain the standing instructions.
- [ ] Block live destinations before first use. The copied `call_app_job` SQL helper has a fixed original-app destination; pausing cron alone does not stop immediate/manual wakes. In the copy only, prepare an approved replacement that refuses outbound dispatch until explicitly configured for the copy, with undo and tests. Do not enable queue processing until every database caller points only to the copy. Disable/deny the original app origin, original backend origin, mail/CRM/analytics/webhook destinations and external services except explicitly approved test dependencies. A browser request block is not server egress isolation. If Cloud cannot enforce the required SQL network sandbox, run migration/RLS mutation tests in a separate network-disabled disposable database, or report BLOCKED.
- [ ] Configure server `APP_ENV` and browser `VITE_APP_ENV` as staging; both base URLs must be the copy origin. Verify the test banner and auth redirect allowlist. Empty/unset APP_ENV means production. Keep `uploads.accept_real=false`; use existing TEST-org upload eligibility. Configure `env.is_staging=true` only in the verified copy after reviewed SQL approval. No switch changes in Main.
- [ ] Inventory copy secrets by name; do not refill inherited production credentials. Add only fresh test encryption/hash salts and the copy's generated backend configuration. Keep email delivery and connectors disconnected. Install a private captured auth inbox before signup tests; verify Auth delivery separately from app mail. An app email allowlist does not constrain Auth mail.
- [ ] Inventory the copied schema, policies, functions, triggers, bucket configuration and default rows. Remix copies structure **without records**, so settings, rule/reference rows, plan limits, prompt rows, BAA versions and private hash/cron configuration may be missing. Prepare a reviewed, explicit non-patient bootstrap from source; do not restore a live database/export or bulk-copy live tables. Source literals and synthetic/public reference fixtures only. Keep new features OFF; enable an existing test-required entitlement only by explicit approval. Do not replay all migrations onto the already-copied schema.
- [ ] Obtain a backup of the copy, show full copy-only setup SQL/undo and wait for backup confirmation and SQL go. Applied ledger/RLS changes also need separate approved SQL; this plan is not execution permission. Preserve all 13 checks, audit math, current RLS and Main's Summit golden.
- [ ] Generate files locally into a fresh private test-run folder using `python3 tools/generate_synthetic_data.py /private/test/RUN/generated`. Use only its synthetic records. Retain filenames, SHA-256, counts, run tag and generator provenance; upload no expected-answer files.
- [ ] Provision fresh TEST practices A/B for isolation, a separate ledger practice, Upload Lab, retention practices, an internal TEST staff org, and 20 distinct load practices. Never copy Summit org/user IDs, its ledger or reports. Use genuine copy accounts and normal verification/MFA/current BAA for E2E; grant roles using reviewed copy-local privileged setup, never editable metadata. SQL-only persona fixtures may be transaction-local, but cannot certify real login.
- [ ] Supply the complete permission manifest, valid positive fixtures, independent outbound observer and trusted run-scoped cleanup adapter described below. Missing fixtures, database connection, captured verification mail, MFA or cleanup are blockers, not passes.
- [ ] Run ledger baseline/approved fix/undo/reconciliation/idempotency checks in the disposable copy first. Then all-role RLS and negative control, genuine E2E, local 100,000-line parser benchmark, hosted 100,000-line ingestion and 20-practice queue load, then retention boundary/hold tests. Keep schedules OFF; explicitly drive only copy-local workers after destination isolation is proven. Queue tests may require a separately approved copy-only scheduler; enable no hourly email/CRM maintenance accidentally.
- [ ] Capture exact pass/fail/skip/blocked counts, SQL fingerprints, timings, counts and numeric report/ledger readback; no PHI, raw DOM, credentials or chart text. Stop on failure; do not blindly retry enqueued work. Cleanup only this run's synthetic users/data/objects/jobs through the reviewed adapter, verify no leftovers, and keep schedules and outbound delivery OFF afterwards.

## 1. What Remix copies

Official documentation: https://docs.lovable.dev/features/projects/remix (read 16 November 2026).

| Item | Documented behavior and implication |
|---|---|
| App code | Snapshot copied; later changes do not sync. Starts unpublished. TanStack server functions/routes are code and carry over; preview can execute them. App/server code reaches the copy's public deployment only on Publish. |
| Database | New built-in backend with copied schema, functions and triggers, **no application records and no app users**. Yes, its application tables start empty, not schema-less. Verify actual target isolation before any use; docs do not establish a safe fallback if provisioning fails. |
| Migrations | Schema is copied directly, **not migration replay**; docs say copied migration files are removed. Whether custom archival folders `drizzle/migrations` and `supabase-source/migrations` are also removed is not specified: inspect the copy and preserve a reviewed source reference separately. Applied history/mirror must not be renumbered or replayed over existing tables. |
| Storage | Bucket settings and policies copy; stored objects do not. Bundled/project code assets are different from bucket objects. Verify every required object/bucket, including signed BAA/report assets. |
| Secrets | User-added names copy, values do not. Automatically generated API keys are new. Verify every name/value-presence without printing values; do not assume managed AI/cron keys are absent. |
| Jobs | Scheduled jobs are not copied. Still inventory pg_cron: custom SQL callers/functions/triggers remain, manual/immediate work can invoke them, and replaying SQL can recreate schedules. |
| Edge functions | Code copies and Lovable normally deploys copied edge functions during remix creation. This app's active workers are ported in-process server handlers; archived `supabase-source/functions` is not authority to deploy duplicate edge workers. |
| Cloud settings | Storage settings/policies and **selected**, not all, sign-in settings copy. Exact selected auth settings, CAPTCHA, mail provider, SSO, redirects and retention/backup inventory must be verified anew. Data-backed app settings do not copy. No blanket guarantee of all Cloud settings. |
| Connections/identity | Connectors, Git sync, collaborators, custom domains and publish state do not copy. Reconnect only isolated test dependencies, never company mail/Zoho. Workspace plan features remain subject to the destination plan. |
| Optional history/Files | Chat/history attachments and Files copy only if selected. Keep these options OFF for this test copy; old backups/attachments are not synthetic seeding. |

**Important correction to old runbooks:** `docs/ENVIRONMENTS.md` describes historical external-backend/manual migration setup and outdated automatic CI instructions. Current `docs/CI_ACCEPTANCE.md` says database/migration CI is manual-only. Neither requires replaying migrations for an ordinary Cloud Remix.

## 2. Every schedule and worker found

Main read-only inventory: **7 active jobs**; upload switch read OFF. This is evidence about Main, not authorization to pause Main. All times below UTC.

### Literal schedules in current migration mirrors

Both canonical mirrors contain the same four `cron.schedule` definitions; do not apply both.

| Job | Schedule | SQL source | Work / live risk | Stop before use in copy |
|---|---|---|---|---|
| audit-worker | every minute | `0030_audit_job_queue.sql` | `audit_wake_worker()` → `call_app_job('audit-worker')`. Immediate wakes also occur outside cron. Runs Tier 1 queue plus Tier 2 tick, with reference import progress. Fixed original-app HTTP destination. | Pause copy job **and** neutralize/rebind the copy caller before enqueueing. |
| connectors-nightly | 02:15 daily | `0041_data_connectors.sql` | `call_app_job('connectors-nightly')` → connector pull/register/parse. Fixed original-app HTTP destination; configured source credentials/paths can add another risk. | Pause copy job; keep all connection rows/credentials absent. |
| monitoring-review-reminders | 13:00 weekdays | `0045_monitoring_review_by_exception.sql` | SQL `monitoring_review_reminders()` queues admin email and stamps reminder state; no direct HTTP in this function. Later mail worker can deliver. | Pause copy job; keep mail providers absent and inbox/outbound safeguards in place. |
| daily-sam | 15:30 daily | `0048_sam_daily_extract.sql` | `call_app_job('daily-sam')` → reserves SAM download, then worker progresses it. Fixed original-app HTTP destination; SAM API/download URL after dispatch. | Pause copy job; no SAM key and no pending reloads. |

### Jobs present live but not created by current literal migration schedule statements

| Job | Schedule | Work / risk | Stop in copy |
|---|---|---|---|
| rcm-hourly | minute 17 every hour | `/api/public/cron/hourly`: frequent + hourly maintenance; email, CRM, ad conversions, audit resumption, monitoring dispatch, alert checks, upload/appeal/re-audit reminders, recovery deadline sweep/rate suggestions, audit-chain verification and **held** retention/deletions. Saved caller targets original app; individual stored live command not returned by safe schedule metadata. | Pause if present; never invoke until all outbound branches isolated. |
| rcm-monthly-leie | 07:00 on day 3 | OIG download/stage; minute worker advances/activates. Saved app route `/api/public/cron/monthly-leie`; exact stored live command not exposed by metadata. | Pause if present; deny reload networking, leave pending reloads empty. |
| staff-mfa-check | minute 23 every hour | Staff MFA removal-check SQL functions exist (`0024`/`0025`); can invalidate sessions and produce security/admin notifications. Exact live job command not exposed, so function binding remains unverified. | Pause if present; verify copy definition before any deliberate security test. |

### Legacy SQL — do not replay

`supabase-source/migrations_legacy/0015_scheduled_jobs.sql` creates **rcm-every-5-min** (`*/5 * * * *`), **rcm-hourly** (`17 * * * *`), **rcm-monthly-leie** (`0 7 3 * *`) through `call_edge_function`; its legacy `0030` also creates audit-worker. rcm-every-5-min is **not in today's live inventory**. The legacy caller is configuration-driven and can point at a live backend if restored/refilled. These are archival, not extra canonical migrations.

### Copy-only pause procedure (proposal, not executed)

Use schedule-list metadata; for each discovered copy job, generate the statement with its verified copy-local ID:

```sql
SELECT cron.alter_job(<verified_copy_job_id>, active := false);
```

The angle-bracket token is an instruction placeholder, not runnable SQL. Run no statement until target pairing and approval are complete. Re-list and prove all inactive. On managed Cloud, direct `cron.job` reads are restricted; use the schedule tool. Existing strict SQL runner's direct catalog check/private connection may therefore be unavailable on Cloud — use a separately provisioned disposable database rather than weakening it. Do not hand-author managed HTTP scheduling SQL. When testing a fresh replay, network-disable the database **before replay**, then pause immediately after each schedule-creating step: post-replay pause alone has a race.

### Queue workers not separate cron jobs

- `pgmq` **audit_jobs**, `audit_job_runs` and `enqueue_audit_run` → prepare, engine, scoring, narrative and publish. `audit-worker.server.ts` currently claims up to **5 jobs** and runs them with `Promise.all`; this differs from the standing one-job-at-a-time rule. Do not silently change it: before load acceptance Fiza must choose whether to retain installed behavior or separately authorize a correction. Twenty concurrent submissions must not silently increase concurrency.
- `chart-review.server.ts` is called by the same cron tick, direct services and hourly resume. One visit per current worker tick; requires direct AI only for actual AI tests. Pause cron alone is insufficient for manual/resume calls.
- `parse-file.server.ts` drains the practice upload queue (`claim_next_upload_file`) on upload/service requests; no dedicated cron creation. Do not upload until target/outbound checks pass.
- `reference-worker.server.ts`, OIG/SAM staged reload leases and ICD-10 staged imports progress on audit-worker wakes. Keep reload/import rows empty and avoid reference-refresh actions during isolation.
- Email outbox (`send-email`), CRM log (`crm-sync`), conversions, monitoring dispatch, upload maintenance and recovery sweeps are driven by hourly/frequent services or publication/hooks, not their own additional cron schedules.
- PHI rekey, admin retry/run-now, booking, support and invitation actions can run on demand. Disable/avoid them during setup; protect them with existing role/session/step-up checks, not blanket authorization bypasses.
- Enterprise webhook delivery currently fails OFF (`DNS_SAFE_DELIVERY_NOT_CONFIGURED`); keep it so. No external webhook subscribers, production enterprise keys or SSO connections are needed.

**Fixed live caller confirmed:** `0014_scheduled_jobs.sql` contains an absolute original project-app URL ending `/api/public/cron/`, and a read-only live function classification confirms that class remains installed. It is not necessarily the canonical `rcm-audit.lovable.app` hostname, but it belongs to the original app and must be treated as LIVE. Its bearer token lives in `app_private.cron_config`; do not read/copy it. Missing copied token/data may cause refusal but is not an isolation guarantee.

## 3. Other paths to live or real people

| Path | Finding and copy containment |
|---|---|
| App/backend configuration | `.env.development`, `.env.production`, `.env.example` retain the live app base URL. Browser clients use VITE backend config; server clients use generated backend config. Inspect all names/pairing without revealing IDs/keys; do not edit generated clients to hardwire a replacement. Test guards contain original IDs/URLs deliberately as **deny lists**, not destinations; preserve them. |
| SEO/navigation | `public/sitemap.xml`, `public/robots.txt` contain live canonical URLs; update only in the copy under separate approval, keep it private/no-index. `VITE_BOOKING_URL` can open/embed a real calendar; keep empty until same-origin test booking exists. |
| Real contact addresses | `src/lib/constants.ts`, BAA pages and email templates contain company support mailto/site links. **0164_call_requests_signed_in.sql hardcodes the real team Gmail recipient** in call-request outbox insertion. APP_ENV alone does not change that recipient; empty mail provider + empty allowlist suppresses delivery. Booking E2E needs a separately approved copy-only test recipient/sink path, not a real booking/resend. No phone/email contact actions during setup. |
| App email | Gmail/Resend connector gateway and Postmark direct transport. Provider credentials must stay empty; allowlist is defense in depth. Invitations, BAA, reports, booking, security/help/plan-interest and maintenance can enqueue mail. Default From/Reply-To still name company addresses even when credentials absent. |
| Auth email / OAuth / SSO | Separate Cloud Auth sender/redirect/CAPTCHA configuration, not app `deliver()`. Keep social/company SSO unlinked; capture test verification/reset/invites in an isolated inbox. Avoid signup until delivery isolation is verified. |
| Zoho | `src/backend/fns/_shared/zoho.server.ts` uses connector gateway and two credentials. Non-production CRM skips; no connector/credential in copy. Health/test-connection actions can still contact a service if connected. |
| AI | Audit Guide uses managed Lovable Gateway; Tier 2 and report summary use direct Anthropic. New managed Gateway key may already allow charged calls. Empty Anthropic key disables actual direct inference but does not prove zero gateway calls. No chat/AI tests until explicitly authorized; network block/mock optional UI-only checks and label them non-AI acceptance. Inspect ANTHROPIC_BASE_URL overrides. |
| Turnstile | Browser script and server verification contact Cloudflare. Preview/dev uses official test keys; published staging hostname is **not** automatically a preview, even if APP_ENV=staging. Use dedicated test pair/config, not production widget. This is an allowed external dependency only when expressly permitted. |
| Monitoring/analytics | Sentry DSN sends telemetry; Slack webhook sends alerts; GTM, Meta CAPI and GA4 can send real analytics. Leave all credentials/IDs unset, confirm browser staging guard and block server conversions; no assumption that consent alone isolates server networking. |
| Registries/references | Prepare worker calls NPPES and CMS PECOS even without a private key; OIG downloads without one; SAM uses key then download URLs; CMS ICD source URLs are public sources. Seed synthetic reference/cache fixtures for deterministic tests; otherwise explicitly allow official reads and do not count them as zero outbound. PECOS_DATASET_ID is a public dataset identifier, not the live application backend. |
| Connectors/storage | Private connector-drop is copy storage, not verified SFTP transport. Clearinghouse/FHIR currently fail pending enrollment/approval. Keep connection rows, secret_ref credentials, external PM/EHR registrations and subscriber URLs absent; all file download/upload must use copy bucket origin. |
| Assets/dependencies | Bundled `.asset.json` pointers can still fetch shared CDN logo/media; fonts fetch Google. These are reads, not live database operations, but strict no-network runs need fixtures/local assets. Package/CDN tarballs are dependency downloads, not permission to call production. |

Two known rule discrepancies relevant to these tests remain unchanged: financial denial references still CASCADE where RESTRICT was requested (proposal only); hourly admin alert dedupe still groups by UTC day instead of requested hour. Include both as baseline failures and ask Fiza which behavior to retain before any correction. No rule/RLS change is authorized here.

## 4. Secret/config names only — no values

### Required for the minimal non-AI test app

- Fresh test-only: `PHI_KEY`, `PHI_SALT`, `SIGNUP_IP_SALT`.
- Staging controls: `APP_ENV`, `APP_BASE_URL`, `STAGING_EMAIL_ALLOWLIST`; browser `VITE_APP_ENV`, `VITE_APP_BASE_URL`.
- Copy-generated backend bindings: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, browser `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`; compatibility alias `SUPABASE_ANON_KEY` only if required by installed runtime. `SUPABASE_SERVICE_ROLE_KEY` is a runtime compatibility name used by this source, **not a Cloud secret the user can retrieve**; generated privileged client/bindings must be verified in the copy. Do not request a fabricated or live key.
- Optional seed/rotation: `STAGING_TEST_PASSWORD`, `PHI_KEY_ID`; no production `PHI_KEYS_PREVIOUS`.
- Managed keys to inventory rather than copy/delete: `LOVABLE_API_KEY`, `LOVABLE_CRON_SECRET`. Legacy app cron additionally depends on copy-local `app_private.cron_config`, a private database row, not an ordinary secret. Provision no dispatch until isolated routing is ready.

### Private test-runner names (not application secrets)

`APP_ENV`, `TEST_APP_URL`, `TEST_SUPABASE_URL`, `TEST_APP_BACKEND_URL`, `TEST_PROJECT_IS_DISPOSABLE`, `TEST_PUBLISHABLE_KEY`, `TEST_SUPABASE_SERVICE_KEY`, `TEST_DB_URL`, `TEST_JOURNEY_FIXTURES`, `TEST_JOURNEY_RESULTS`; load runner `STAGING_APP_URL`, `STAGING_SUPABASE_URL`, `STAGING_PUBLISHABLE_KEY`; private inbox/cleanup names `STAGING_EMAIL_INBOX_DIR`, `STAGING_CLEANUP_SCRIPT`.

Cloud does not expose service-role key/database password to the user. Existing private runners requiring them are **blocked on an ordinary Cloud-only copy unless a supported isolated access mechanism is verified**. A separate owned disposable database may be necessary for exhaustive SQL/RLS replay; do not claim Remix alone supplies these credentials or ask for live ones.

### Must remain empty/disconnected for ledger/RLS/load/retention tests

`GOOGLE_MAIL_API_KEY`, `RESEND_API_KEY`, `POSTMARK_SERVER_TOKEN`, `ZOHO_CRM_API_KEY`, `BOOKING_WEBHOOK_SECRET`, `SLACK_WEBHOOK_URL`, `SENTRY_DSN`, `SAM_API_KEY`, `ANTHROPIC_API_KEY`, `ANTHROPIC_BASE_URL`, `AVAILITY_CLIENT_ID`, `AVAILITY_CLIENT_SECRET`, `CLEARINGHOUSE_VENDOR`, `META_PIXEL_ID`, `META_CAPI_TOKEN`, `GA4_MEASUREMENT_ID`, `GA4_API_SECRET`, `VITE_GTM_ID`, `VITE_BOOKING_URL`, `PHI_KEYS_PREVIOUS`.

Also keep production mail identity names empty initially: `EMAIL_PROVIDER`, `EMAIL_FROM`, `EMAIL_FROM_ADDRESS`, `EMAIL_FROM_NAME`, `EMAIL_REPLY_TO`. Clearing EMAIL_PROVIDER alone does **not** turn delivery off (it defaults to Resend); absent provider credentials and network containment do.

### Only for separately approved E2E dependencies

- Test-only `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` where preview's built-in test mode is not applicable.
- Test-only captured app-mail provider credentials/identity, narrow `STAGING_EMAIL_ALLOWLIST`; never linked production Gmail/Zoho. Existing app supports Gmail/Resend/Postmark, **not an implemented local SMTP sink**. Provider sink/suppression or copy-only adapter must be proven first. Auth captured inbox is separate.
- Direct `ANTHROPIC_API_KEY` only for genuine synthetic Tier 2/summary AI acceptance under approved account/agreements/budget. Guide uses copy-managed `LOVABLE_API_KEY`. Not required for ledger, RLS, local parser or retention checks; absence means genuine AI E2E stays BLOCKED, not passed.

## 5. Synthetic seeding and acceptance

### Organizations, personas and prerequisites

- At least practice A and B with owner/member each; separate assigned/unassigned coder, sales, admin, anonymous persona; deactivated and insufficient-MFA/session variants.
- Enterprise group and partner admins **and** ordinary members/outsiders via separate enterprise memberships, not invented new profile roles. Published-only safe summaries for delegated access. Inventory every installed role/service boundary; service privileged access is fixture setup only, not proof of RLS.
- Ledger/retention/Upload Lab and 20 load practices stay separate; all non-staff orgs `is_test=true`, staff internal TEST. Prepare current configured BAA/version/details through explicit source/synthetic bootstrap, then genuine signing for E2E.
- The existing Seed button creates 240 fictional claims and five roles, **auto-confirms users**, omits many E2E/permission prerequisites and resets previous staging-seed orgs before reseeding. It is **not sufficient** for all-role or signup/retention acceptance. Do not invoke as a blanket setup/reset; use generator-provenance fixtures and explicit reviewed setup. No auto-confirm signup workaround.
- Hash/encryption/private signing keys must be fresh; current agreement content/bundled fonts and public rule/reference configuration must be validated, not taken from a live export. Missing baseline rows or unsupported bootstrap remain blockers.

### Files

Use generated `claims_837p.txt`, `remittance_835.txt`, `charge_detail.csv`, `payment_detail.csv`, `ar_aging.csv`; optional fee schedule, denial report, CPT frequency, staff roster and synthetic LEIE fixture. Generated hearing files are separate fixtures. Required inputs use either matching CSV pair or X12 pair; overlap/replay tests deliberately exercise both with unchanged precedence and source preservation. Synthetic Tier 2 notes only; expected answers stay outside uploaded ZIPs.

Use `docs/golden_expected.json` unchanged for the isolated golden case: **130 lines / $861.02** for the named payer. Do not use obsolete 132/$872.58 ZIP or mutate Main Summit. Golden fixture requires verified database clock **2026-09-15**; on a hosted copy without clock isolation that exact historic golden is BLOCKED, not a license to rewrite dates/math.

### Test order and concrete acceptance

1. **Ledger:** record source claims/remits, ledger rows/events and report hashes; apply only separately approved proposed fix in copy; verify same canonical contribution across repeated syncs (second sync adds **0**), correct recoverable categories/period-vs-annualized reconciliation, 835-paid evidence, undo and no deletion of shared-source data. Do not force ledger total to equal report total. Denial FK preservation discrepancy is explicit approval work, not silent cleanup.
2. **RLS:** `tests/sql/role_isolation_matrix.sql` plus strict `tools/test-project-rls.py` manifest for every installed table, bucket and RPC/overload/role. Valid authorized reads/writes with actual postconditions; wrong-org/anonymous/staff/unassigned/expired-session denials. Missing fixtures/constraint failures cannot count as authorization success. Network-isolated local permissive-policy negative control must expose the known leak. No policy weakening in Main.
3. **E2E:** existing `tools/test-project-journeys.py` A/B/C; signup/captured verification, profile/providers/current BAA, uploads/mapping, queue/report, password-gated PDF, genuine staff MFA, eligible Tier 2 findings and QA readback, test booking. Synthetic intercepted UI tests are not persistence/security acceptance. B/C require real eligible AI evidence, not fabricated stored answers.
4. **100,000 lines:** `APP_ENV=staging bun tools/synthetic-load-data.ts 100k /private/test/claims-100k`, then existing `benchmark-claim-parser.ts` with manifest/results paths. Assert **exactly 100,000 parsed lines**, hashes, bytes, elapsed time and ms/100k. This is **local CSV parse/mapping only**, not hosted ingestion. Separately upload bounded parts (existing **50 MiB** cap), verify durable copy DB counts and queue/report timing. No requested speed pass threshold is invented; report actual timings.
5. **Load:** existing `tools/load_test.ts --staging --runs 20` with 20 private synthetic accounts/orgs. Observe queue/retries/terminal status and published report readback for all 20; 45-minute harness timeout, separately report product under-30-minute target. Distinguish installed five-job concurrency discrepancy from standing single-job rule. No paid capacity upgrade/AI run without approval.
6. **Retention:** fresh TEST orgs are intentionally excluded by normal retention selection; cannot honestly prove production-like eligibility merely by ageing TEST data. First test normal TEST exclusion and hold/deletion refusals. Production-like boundary fixtures need separate explicit approval in a network-disabled disposable database, never flipping real-upload flag or deleting Main. Exercise greatest-clock boundary, configured days, before/at/after threshold, draft scrub lifecycle, active queue, current/superseded/withdrawn/corrected reports, legal holds and retained financial evidence. Current purge function **holds** and returns 0; actual destructive purge remains BLOCKED until approved lifecycle SQL passes isolation, including failed-storage paths. Dry-run log is daily proof, not evidence that purge works. Record exact objects/rows/due/held/purged counts and hash-chain preservation.

## Findings, approval and status

Only this plan document is saved. No code, migration, database row, secret, schedule, setting, remix or deployment changed. No SQL/AI/mail/load/retention test executed; pass/fail counts **not applicable** for planning.

Before execution: independent copy/backend; copy-only backup + full SQL + go; safe job-helper rebinding; missing schema-data bootstrap; captured Auth/app inbox; exhaustive valid permission fixtures; private SQL/runner access; verified clock; trusted scoped cleanup; chosen worker-concurrency/financial-FK/alert-dedupe behavior; approved AI budget if genuine AI E2E is desired. If any isolation/setup prerequisite fails, STOP that database work — never use live as fallback.
