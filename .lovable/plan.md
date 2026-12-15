# Go-live readiness: long data, feature flags, retention


## 1. Long data (12+ months)

No date cap exists. `start_audit()` sets the audit period to the earliest and latest date of service of all the practice's claims, and every check annualises from that period. Tier 2 reuses the same period. The live database only holds 307 claims, so nothing below has been proven at 12-month volume.

| Limit | Value | Where | When hit |
|---|---|---|---|
| One uploaded file | 50 MB | `src/lib/file-security.ts` `MAX_UPLOAD_BYTES` | File refused ("empty or larger than 50 MB"); a large 12-month 837/835 must be split |
| ZIP | 50 MB zipped, 100 files, 500 MB unpacked, 100:1 ratio, no nested ZIP, members over 50 MB skipped | `src/lib/upload-archive.ts` `ZIP_LIMITS` | Whole ZIP refused with a plain reason; oversized members skipped and listed |
| Upload batch | 100 files, 500 MB, 300 files per 24 h (per-practice override exists) | DB `upload_limits()`, `upload_limit_overrides` | "Daily upload limit reached" |
| File processing | 10 minutes per file; 3 practices at once, 1 file per practice; 40 s wait for a slot | DB `upload_fail_overdue()`, `claim_upload_slot()` | File marked failed "please upload again" |
| Each audit check | 5 minutes, 3 attempts, 5 jobs per worker tick | `run-audit.server.ts` `ENGINE_TIMEOUT_MS`, DB `audit_cancel_overdue()`, `audit_claim_jobs()` | Check fails with ENGINE_TIMEOUT, admins alerted, run fails |
| Signed-in database calls | 8 s (anonymous 3 s) | role settings | Start audit, checklist, claim lists fail on very large data |
| Tier 2 sample | 5–30 charts per provider, default 10, fixed whatever the period length | DB `request_tier2()`, `tier2.sample_size_default` | Clamped silently |
| Tier 2 plan allowance | 20 charts per quarter (Complete) | `plan_settings` | Enforcement point not verified |
| Chart note file | 50 MB; DOCX 50 MB unpacked / 500 parts; PDF 200 MB decoded; scanned notes kept but not read | `file-security.ts`, `_shared/note-pdf.server.ts` | Note refused with a fixed reason |
| AI chart review | 1 visit per tick, 30 s per call, 3 timeouts then fallback to human review | `chart-review.server.ts`, `_shared/claude-retry.server.ts` | Visit flagged for a coder, run continues |
| Report lists | top 10 findings / action plan, top 25 underpayments, top 10 denial reasons, 15 recommended fixes, 500 appealable denial lines | DB `build_report_payload`, `engine_underpayment`, `engine_denials`, `_overview_v1_compute`; `report-to-rcm.ts` | Lists shortened; totals are computed before the cut |
| PDF | Browser print, no size cap; server PDF is off (`server_report_pdf` has no row) | `RcmPrintCopy.tsx` | None found |

Not verified: hosting memory when reading a 50 MB file, any shortening of chart-note text before the AI call (none found), paging on claim-level screens.

Risks for 12+ months, in order: the 50 MB file limit, the 5-minute check limit, the 8-second limit on start. No load-test script is built; your own 12-month dermatology pack is the test, and no limit is changed in this work.

## 2. Feature flags


The database has 0 real practices and 1 Test practice.

| Flag | Controls | Now | Real practice gets it | Go-live |
|---|---|---|---|---|
| adjustments_log | Adjustments log page | on, 0% | No, Test-only in `_adjustments_log_enabled` | Leave |
| billing | Admin Billing tab only; no practice use found | off | No | Leave off |
| call_requests | "Request a call" form | on, 0%, no list | No (0% means nobody) | Set 100% |
| changes_0186 | Appeals additions, Recovery, Claims recovery, BAA names list, payer deadlines | on, 0% | No, Test-only in `_changes_0186_enabled` | Leave |
| chart_review_ai, feedback, release_notes, report_history, ai_connection_test | AI chart reading, feedback box, What's new, report versions, admin AI test | on | Yes | Leave |
| free_report_trim | Free-plan report locked/trimmed (Test exempt) | on, 100% | Yes | Leave |
| quick_wins | Top-5 quick wins on the report | off | No | Leave off |
| report_overview_v1 | New Overview report | on, 100% | No, trigger `report_input_snapshot_0187` requires Test | Leave value |
| status_page | Public status in `/api/health` | off | No | Leave off |
| summit_demo | Demo data on a Test practice | on, 0% | No | Turn off |
| supplemental_audit | Patient A/R, rejections, extra uploads | on, 0% | No, Test-only in `_supplemental_enabled` | Leave |

Flags the code reads that have no row (so off): `repeat_free_audit_check` (holds a second free audit for review), `safe_file_archival` (practice file removal, currently "paused"), `server_report_pdf`, `recovery_autopilot`, `overturn_rate_suggestions`, `admin_alerts_extended`, `admin_failed_signins`, `canonical_recovery`, `education_log`.

Also limited to Test practices: uploading at all (`uploads.accept_real=false`, enforced in `register_file` and storage policy), the saved data-review snapshot and claim drill-downs on the new report, test NPIs and tax IDs, and exemptions from plan, seat and free-report limits. NPPES checks, monthly monitoring and retention skip Test practices.

Consequence: with today's values a real practice cannot upload, and after uploads open it gets the old report without Overview, Recovery, Appeals additions or the BAA names list. Section 4 opens the approved ones.

Value-only SQL (not run; the Admin, Product operations screen does the same and logs it):

```sql
BEGIN;
UPDATE public.feature_flags SET rollout_percent = 100, updated_at = now() WHERE flag = 'call_requests';
UPDATE public.feature_flags SET enabled = false, updated_at = now() WHERE flag = 'summit_demo';
INSERT INTO public.feature_flags (flag, enabled, rollout_percent, organization_allow_list)
VALUES ('repeat_free_audit_check', true, 100, '{}') ON CONFLICT (flag) DO NOTHING;
SELECT flag, enabled, rollout_percent FROM public.feature_flags
 WHERE flag IN ('call_requests','summit_demo','repeat_free_audit_check');
COMMIT;
```

## 3. Retention and deletion (PRD 13.3)

### Today
- `purge()` in `src/backend/fns/daily-jobs.server.ts` only writes a "held" line; hourly job logs a daily dry-run count; nothing is deleted.
- `retention_due()` already picks the right practices: not internal, not client, not Test, not already purged, last report or upload older than `retention.prospect_days` (90), no run or file in progress.
- `request_deletion()` (owner) and `admin_decide_deletion()` (admin, logged) work; 0 requests exist. The admin "Run deletion now" button reports "Deletion completed" although nothing happens.
- `purge_org_phi()` exists (background role only) but is out of date: it also wipes the BAA staff list, A/R totals and CPT frequency, and misses newer tables (claim versions, rejections, patient A/R, scrubber, appeals, recovery ledger, claim drill-down rows).
- Days are read from two keys: `retention.prospect_days` (set, 90) and `retention.days_after_release` (not set; used by scrubber drafts and the practice Settings card, which therefore shows "awaiting approval").

### Build
1. Inventory test: every practice-scoped table classified delete / keep / keep-redacted; the test fails when a new table is unclassified.
2. Migration 0194 (run file for you, journal 194 to 195 rows, not applied by me):
   - `retention.purge_enabled` setting, absent = off, changed only through the existing admin setting save with fresh verification.
   - `retention_purges` table: practice, reason, status, saved file paths, row counts, timestamps; RLS admin read only.
   - New `purge_practice_data(p_org, p_reason, p_request)`: refuses unless the switch is on; refuses internal practices; automatic reason also refuses client and Test; saves file paths first; deletes chart notes, AI reviews, sample visits, claims, lines, versions, remits, denials, rejections, patient A/R, scrubber rows, drill-down rows and file rows in one transaction; keeps reports, run totals, findings without claim links, BAA records, staff list, users and audit log; stamps `phi_purged_at`; writes one audit line with counts only. `SET search_path`, revoked from public/anon/authenticated, background role only.
   - Both day settings read from `retention.prospect_days`.
3. `daily-jobs.server.ts`: when the switch is off, behave exactly as today. When on: call the new function, then remove storage files from the saved paths in batches of 100, retrying next hour until all are gone, and only then mark the purge and any deletion request completed. At most 5 practices per hourly run.
4. Deletion requests: approval needs fresh admin verification; "Run deletion now" shows held / completed truthfully; processing is the same path with reason `deletion_request` (allowed for clients and Test).
5. Screens: admin Data retention card gains the on/off switch and the list of practices due (names and dates only); practice Settings card shows the real period.
6. Tests: SQL on a throwaway database (switch off deletes nothing, kept rows and report payload unchanged byte-for-byte, client/Test/internal refused, re-run is a no-op, storage retry), role isolation matrix entries, unit tests for the hourly job.

### Switching on (your steps, later)
Run 0194, review the dry-run list, set `retention.purge_enabled` to true in Admin.

### Open points I assumed
- Parsed claim-level rows are deleted with the raw files (matches the wording shown to practices).
- Saved report payloads are kept as they are; the test confirms whether any claim-level rows remain in them and I report that before the switch can be turned on.

## 4. Migration 0195: open Test-only features to real practices

Separate run file for you, not applied by me, to be run after 0194 (journal 195 to 196 rows). Same pattern as 0193: preflight on the journal and on the checksum of each function it replaces, same owner, `search_path` and grants as today, read-only post-check.

Five functions carry the Test-only condition and are re-created without it; nothing else in them changes:
- `_changes_0186_enabled`: on for any practice while the `changes_0186` flag is enabled. `_adjustments_log_enabled` follows it and needs no change.
- `_supplemental_enabled`: on for any practice while `supplemental_audit` is enabled.
- `report_input_snapshot_0187` (saves the Overview and data-review snapshot), `report_metric_claims_page` and `report_overview_claims_0189` (claim drill-downs): keep the `report_overview_v1` flag and membership checks, drop the Test condition.

Undo block: a second transaction in the same file, commented out, that restores the five current definitions byte-for-byte (checksums verified) and removes the journal row.

App changes that go with it (three places check Test themselves): `Onboarding.tsx` and `UploadCenter.tsx` supplemental uploads, and the BAA names list in `baa-download.server.ts`. They will ask the database gate only, so they stay off until 0195 is run.

Unchanged: `free_report_trim`, `uploads.accept_real`, flag values, plan rules, RLS, audit math. Each flag stays the off switch for its feature.

What changes for a real practice once 0195 is run: new reports get the Overview (existing saved reports do not change); the BAA step asks for the names list; Recovery, Claims recovery and Appeals additions appear where the practice's plan allows them; extra upload types appear.

Tests: SQL on a throwaway database (real practice gets each gate with the flag on and loses it with the flag off, other practices' data still refused, undo restores exact checksums), role isolation matrix, unit tests for the three app checks.

## Files
Hourly job (`daily-jobs.server.ts`), `src/lib/retention.ts`, the admin retention and practice detail screens, practice Settings, `docs/0194_*` and `docs/0195_*` SQL files (body and run file each), `Onboarding.tsx`, `UploadCenter.tsx`, `baa-download.server.ts`, new tests, project record and security docs.

Finish: full test suite and production build, counts reported.

Not touched: audit math, scoring, report numbers, RLS on existing tables, BAA text, `uploads.accept_real`, the audit log's existing rows.
