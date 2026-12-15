# Go-live readiness: long data, feature flags, retention

Read-only findings first, then the one piece that needs building (retention). Nothing has been changed or run.

## 1. Long data (12+ months)

No date cap exists. `start_audit()` sets the audit period to the earliest and latest date of service of all the practice's claims, and every check annualises from that period. Tier 2 reuses the same period. The live database only holds 307 claims, so nothing below has been proven at 12-month volume.

| Limit | Value | Where | When hit |
|---|---|---|---|
| One uploaded file | 50 MB | `src/lib/file-security.ts` `MAX_UPLOAD_BYTES` | File refused ("empty or larger than 50 MB"); a large 12-month 837/835 must be split |
| ZIP | 50 MB zipped, 100 files, 500 MB unpacked, 100:1 ratio, no nested ZIP, members over 50 MB skipped | `src/lib/upload-archive.ts` `ZIP_LIMITS` | Whole ZIP refused with a plain reason; oversized members skipped and listed |
| Excel | 50 MB, 100 internal parts | `parse-file.server.ts` | Refused, asks for CSV |
| Upload batch | 100 files, 500 MB, 300 files per 24 h (per-practice override exists) | DB `upload_limits()`, `upload_limit_overrides` | "Daily upload limit reached" |
| File processing | 10 minutes per file; 3 practices at once, 1 file per practice; 40 s wait for a slot | DB `upload_fail_overdue()`, `claim_upload_slot()` | File marked failed "please upload again" |
| Each audit check | 5 minutes, 3 attempts, 5 jobs per worker tick | `run-audit.server.ts` `ENGINE_TIMEOUT_MS`, DB `audit_cancel_overdue()`, `audit_claim_jobs()` | Check fails with ENGINE_TIMEOUT, admins alerted, run fails |
| Run with nothing queued | 15 minutes | DB `audit_cancel_overdue()` | Run failed and alerted |
| Signed-in database calls | 8 s (anonymous 3 s) | role settings | Start audit, checklist, claim lists fail on very large data |
| Free plan | 1 audit per 12 months; re-audit 90 days (Essentials) or quarterly (Complete); Test and admin exempt | DB `audit_runs_plan_guard()` | "PLAN_LIMIT" message |
| Tier 2 sample | 5–30 charts per provider, default 10, fixed whatever the period length | DB `request_tier2()`, `tier2.sample_size_default` | Clamped silently |
| Tier 2 plan allowance | 20 charts per quarter (Complete) | `plan_settings` | Enforcement point not verified |
| Chart note file | 50 MB; DOCX 50 MB unpacked / 500 parts; PDF 200 MB decoded; scanned notes kept but not read | `file-security.ts`, `_shared/note-pdf.server.ts` | Note refused with a fixed reason |
| AI chart review | 1 visit per tick, 30 s per call, 3 timeouts then fallback to human review | `chart-review.server.ts`, `_shared/claude-retry.server.ts` | Visit flagged for a coder, run continues |
| Report lists | top 10 findings / action plan, top 25 underpayments, top 10 denial reasons, 15 recommended fixes, 500 appealable denial lines | DB `build_report_payload`, `engine_underpayment`, `engine_denials`, `_overview_v1_compute`; `report-to-rcm.ts` | Lists shortened; totals are computed before the cut |
| PDF | Browser print, no size cap; server PDF is off (`server_report_pdf` has no row) | `RcmPrintCopy.tsx` | None found |
| Connector sync | 25 files per run | `connectors.server.ts` | Rest waits for the next night |

Not verified: memory and CPU of the hosting worker when reading a 50 MB file, whether chart-note text is shortened before the AI call (no cut found), and paging on claim-level screens.

Risks for 12+ months, in order: the 50 MB file limit, the 5-minute check limit, the 8-second limit on start. First build step is therefore a synthetic 12-month load test on a Test practice (about 60,000 claims), reporting timings against each limit before any limit is changed.

## 2. Feature flags

Rules read from `feature_enabled()`: off if `enabled=false`; otherwise on for a practice in the allow list or inside the rollout percent. Database has 0 real practices and 1 Test practice.

| Flag | Controls | Now | Real practice gets it | Go-live |
|---|---|---|---|---|
| adjustments_log | Adjustments log page | on, 0% | No, Test-only in `_adjustments_log_enabled` | Leave |
| ai_connection_test | Admin "test AI connection" | on, 100% | Staff only | Leave |
| billing | Admin Billing tab only; no practice use found | off | No | Leave off |
| call_requests | "Request a call" form | on, 0%, no list | No (0% means nobody) | Set 100% |
| changes_0186 | Appeals additions, Recovery, Claims recovery, BAA names list, payer deadlines | on, 0% | No, Test-only in `_changes_0186_enabled` | Leave |
| chart_review_ai | AI reading of Tier 2 chart notes | on | Yes | Leave |
| feedback | Feedback box on What's new | on, 100% | Yes | Leave |
| free_report_trim | Free-plan report locked/trimmed (Test exempt) | on, 100% | Yes | Leave |
| quick_wins | Top-5 quick wins on the report | off | No | Leave off |
| release_notes | What's new list | on, 100% | Yes | Leave |
| report_history | Earlier report versions | on, 100% | Yes | Leave |
| report_overview_v1 | New Overview report | on, 100% | No, trigger `report_input_snapshot_0187` requires Test | Leave value |
| status_page | Public status in `/api/health` | off | No | Leave off |
| summit_demo | Demo data on a Test practice | on, 0% | No | Turn off |
| supplemental_audit | Patient A/R, rejections, extra uploads | on, 0% | No, Test-only in `_supplemental_enabled` | Leave |

Flags the code reads that have no row (so off): `repeat_free_audit_check` (holds a second free audit for review), `safe_file_archival` (practice file removal, currently "paused"), `server_report_pdf`, `recovery_autopilot`, `overturn_rate_suggestions`, `admin_alerts_extended`, `admin_failed_signins`, `canonical_recovery`, `education_log`.

Also limited to Test practices: uploading at all (`uploads.accept_real=false`, enforced in `register_file` and storage policy), the saved data-review snapshot and claim drill-downs on the new report, test NPIs and tax IDs, and exemptions from plan, seat and free-report limits. NPPES checks, monthly monitoring and retention skip Test practices.

Consequence: with today's values a real practice cannot upload, and after uploads open it gets the old report without Overview, Recovery, Appeals additions or the BAA names list. Those are fixed in function code, not flag values, so opening them needs a reviewed migration that I would prepare as a run file like 0192/0193 once you name which ones go live.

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
- The public Security and Legal pages already promise 90-day deletion.

### Build
1. Inventory test: every practice-scoped table classified delete / keep / keep-redacted; the test fails when a new table is unclassified.
2. Migration 0194 (run file for you, journal 194 to 195 rows, not applied by me):
   - `retention.purge_enabled` setting, absent = off, changed only through the existing admin setting save with fresh verification.
   - `retention_purges` table: practice, reason, status, saved file paths, row counts, timestamps; RLS admin read only.
   - New `purge_practice_data(p_org, p_reason, p_request)`: refuses unless the switch is on; refuses internal practices; automatic reason also refuses client and Test; saves file paths first; deletes chart notes, AI reviews, sample visits, claims, lines, versions, remits, denials, rejections, patient A/R, scrubber rows, drill-down rows and file rows in one transaction; keeps reports, run totals, findings without claim links, BAA records, staff list, users and audit log; stamps `phi_purged_at`; writes one audit line with counts only. `SET search_path`, revoked from public/anon/authenticated, background role only.
   - Both day settings read from `retention.prospect_days`.
   - `purge_org_phi` left in place, unused.
3. `daily-jobs.server.ts`: when the switch is off, behave exactly as today. When on: call the new function, then remove storage files from the saved paths in batches of 100, retrying next hour until all are gone, and only then mark the purge and any deletion request completed. At most 5 practices per hourly run.
4. Deletion requests: approval needs fresh admin verification; "Run deletion now" shows held / completed truthfully; processing is the same path with reason `deletion_request` (allowed for clients and Test).
5. Screens: admin Data retention card gains the on/off switch and the list of practices due (names and dates only); practice Settings card shows the real period.
6. Tests: SQL on a throwaway database (switch off deletes nothing, kept rows and report payload unchanged byte-for-byte, client/Test/internal refused, re-run is a no-op, storage retry), role isolation matrix entries, unit tests for the hourly job, full suite and build.

### Switching on (your steps, later)
Run 0194, review the dry-run list, set `retention.purge_enabled` to true in Admin.

### Open points I assumed
- Parsed claim-level rows are deleted with the raw files (matches the wording shown to practices).
- Saved report payloads are kept as they are; the test confirms whether any claim-level rows remain in them and I report that before the switch can be turned on.
- No warning email before deletion.

## Files
`src/backend/fns/daily-jobs.server.ts`, `src/lib/retention.ts`, `src/pages/admin/AdvancedSettings.tsx`, `src/pages/admin/OrgDetail.tsx`, `src/pages/portal/Settings.tsx`, `docs/0194_retention_purge.sql`, `docs/0194_RETENTION_PURGE_RUN.sql`, `tests/retention-*.test.ts`, `tests/sql/retention_purge.sql`, `tests/sql/role_isolation_matrix.sql`, `tools/` load-test script, `docs/PROJECT_RECORD.md`, `docs/SECURITY.md`.

Not touched: audit math, scoring, report numbers, RLS on existing tables, BAA text, `uploads.accept_real`, the audit log's existing rows.
