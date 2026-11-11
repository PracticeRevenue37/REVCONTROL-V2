# Admin saving, retention review and AI reliability follow-ups

## Boundaries
- Backup confirmation received: `rcm-audit_261111.backup`, completed 11 November 2026 at 11:07 UTC. This is user-confirmed, not independently inspected.
- Real uploads remain OFF. No publication, setting-value changes, audit math changes, prompt changes, migrations, purge or production test copy.
- Items 2, 4, 5 and 7 from the earlier database review remain unapplied: the disposable database gate failed because Docker is unavailable. That failure is not bypassed by this plan.

## 1. Engine-settings save fix — code only
- Change only the Thresholds save caller in `src/pages/admin/EngineSettings.tsx` from the uninstalled `admin_set_setting_reviewed` to installed `admin_set_setting`, passing only its supported key/value arguments and requesting authenticator verification like retention.
- Preserve the existing reason field, value parsing, server authorization, five-minute session-bound proof and hash-chained setting audit. The installed function does not persist the entered reason; do not claim it does or silently alter the database contract.
- Keep all existing values unchanged. Test using synthetic preview interception: read a setting, type exactly the same value, verify once, save, reload and confirm the same value. Test cancellation and server refusal too.
- Extend the existing API tests and retention browser checks, at 390/1024/1440 in light/dark. Synthetic interception proves the UI flow, not genuine admin-session acceptance; Fiza performs the real-account steps below.

## 2. Preview click steps
Open the preview, sign in normally as your admin account and complete two-step sign-in. Open the top-left menu → **Settings**.

### Retention
1. Choose **Data retention**; confirm the value is **90** and leave it unchanged.
2. Click **Review change**; enter `Verify unchanged 90-day retention` in **Reason**.
3. Click **Verify & save**. If prompted, enter one current authenticator code and complete verification.
4. Confirm **Retention period saved.** Reload the page, return to **Data retention**, and confirm **90**.

### Engine settings — after the fix
1. Choose **Audit engine** → **Thresholds**. Note the exact current value of one numeric setting.
2. Enter `Verify unchanged engine setting` in **Reason**.
3. Select that row's value and retype exactly the same text; this reveals its **Save** button without changing the value.
4. Click that row's **Save**. If prompted, verify once with the current authenticator code; never change a switch or threshold.
5. Confirm the saved message. Reload, return to **Audit engine** → **Thresholds**, and compare the same key/value.

A still-fresh verified session may need no additional prompt. Any repeated identity refusal remains a failure to investigate, not a reason to bypass verification.

## 3. Retention dry run — proposal only, do not implement or enable
- Deletion is currently held at `src/backend/fns/daily-jobs.server.ts:216–229`: `purge()` writes `retention_held_financial_review` and returns `held`. It does not remove storage files or redact reports. Hourly maintenance calls it at lines 352–357.
- Current `retention_due()` in `supabase-source/migrations/0134_retention_greatest_clock.sql` excludes clients, test/internal organizations, already-purged organizations and in-progress work. It uses the later of upload time and report publication time, but reads the obsolete `retention.days_after_release` key with a 90-day fallback. This discrepancy must be explicitly reviewed, not silently fixed.
- Proposed daily dry run: one bounded queued job, default-OFF product switch and existing plan/limit controls. Use authoritative `retention.prospect_days=90`; include only prospect organizations with uploads, exclude clients/test/internal/already-purged and busy practices. Calculate eligibility 90 days after the later last upload or report publication, with a fixed clock in tests.
- Persist one daily practice decision plus each candidate file's ID and reason through hash-chained activity records; no filenames, storage paths, patient content or raw contact details. Deduplicate same-day records, log an empty-day completion, paginate all candidates and keep deletion held. Include raw uploads/chart notes only; never signed BAA or export files.
- Review its full SQL/undo separately if the authoritative read, daily deduplication or queue registration needs schema work. No schedule or switch is enabled by this plan.
- Tests: exact 90-day boundary, new upload/report resets the clock, excluded organization classes, busy work, all candidate pages, repeat-day deduplication, and assertions that no delete/storage-remove/redaction function is called.

## 4. LEIE diagnostics — code only; staging execution blocked
- Add a strict server-only diagnostic record at download/body/parse/staging/progress/activation boundaries: fixed stage, reload ID, HTTP status when available, allowlisted content type, actual byte count, parsed/processed/activated row counts and fixed failure code. Unknown values remain null, not invented zeros.
- Never log response body, headers beyond sanitized content type/status, row contents, names, URLs with credentials, uploaded paths or raw exceptions. Reuse existing structured server logging without a new database diagnostics table.
- Preserve staged part loading, leases and atomic `leie_activate`; never replace the active list on incomplete/invalid loads. Do not use `leie_sample.csv`.
- Current parsing/minimum-row checks do not establish comprehensive official-file validation, and the stronger small-list activation guard is still held SQL. Diagnostics alone do not repair those gaps; any failure of isolated validation stops acceptance and is reported without applying held SQL.
- Unit tests use synthetic responses for network failure, non-200/HTML, body failure, invalid CSV, stage/progress failure and successful activation; assert only allowlisted fields reach logs.
- **Do not run a reload now:** no isolated staging app/backend/normal admin session is configured here. Once provisioned with this revision and its worker, sign in normally on staging → menu → **Reference data** → `leie` row → **Run refresh**, without uploading a file. Follow through terminal validated activation, compare before/after counts/version and record safe diagnostics.
- Fiza confirmed **separate staging environment**. This only replaces staging's own active list; production's 80,583 rows remain untouched. Production refresh requires separate explicit authorization after staging acceptance. No sample copy of production is used to create staging.

## 5. Tier 1 usage — SQL review only; stop before implementation/application
- Provider usage is currently discarded in `run-audit.server.ts:397–402`; existing operations events retain outcome/run ID, not token counters. No truthful historical backfill is possible.
- Propose a dedicated service-written per-transport-attempt summary usage table, not report totals or client-writable metadata. Full proposed SQL is in `docs/reviews/2026-11-11-followups/tier1-summary-usage.proposed.sql`.
- Rows contain IDs, actual model, start/finish, status, observed input/output tokens, duration and fixed error code only. Missing provider usage remains null. Capture usage before schema/number validation so rejected billable responses count; count transport retries and schema repair calls separately. An interrupted call stays unknown, not zero. No prompts, notes or provider response content stored.
- After separate SQL approval and a working disposable gate: add usage capture to summary calls, aggregate only complete measured run cohorts at existing configured input/output prices, and retain **No data yet** for absent/incomplete data. Include retry/repair cost without changing audit figures or Tier 2 calculations.
- Extend role isolation tests for the new table and run arithmetic, missing-usage, zero-usage, retries, schema failure and admin-only aggregate tests. No real AI calls in tests.

## Technical scope and acceptance
- Code to change after approval: engine Thresholds save and safe LEIE diagnostics, plus their focused synthetic tests; no new pages or visual redesign.
- Documentation: result report and roadmap. SQL remains an unregistered review document, not a migration mirror.
- Run relevant tests, intended full suites and changed-file lint; inspect preview errors. Genuine admin saving and real staging reload are explicitly unverified until their normal authenticated paths succeed.
- Stop database work if isolated setup fails; do not use the live database as a test substitute. Publish nothing.