# Task 7 — retention verification

## Evidence so far
- Real uploads are OFF; `retention.prospect_days` remains 90.
- The preview retention page reads/writes `retention.days_after_release`, which has no configured row, through `admin_set_setting_reviewed`, which is not installed. Synthetic preview reproduction succeeds at verification and fails at save with PGRST202. This does not reproduce the reported 42501 identity refusal against a genuine admin session.
- Installed `admin_set_setting` already enforces admin access, five-minute session-bound verification and audit logging. No migration is proposed.

## Proposed code-only change
- Change the Data retention card in `src/pages/admin/AdvancedSettings.tsx` to read/save the existing `retention.prospect_days` key through installed `admin_set_setting`, keeping the value at 90 during acceptance. Preserve one authenticator challenge per save and all server checks.
- Do not add a generic fallback from reviewed settings: that would bypass the held real-upload safeguard. Do not change other setting meanings or upload controls.
- Add synthetic regression coverage in `tests/api-errors.test.ts` for the exact 90-day key, successful verification followed by saving, cancellation, identity refusal, and representative existing admin-setting saves.
- Add synthetic preview acceptance for save/readback and cancellation at 390/1024/1440. Report this as intercepted UI acceptance, not a genuine admin/server security test. The preview minted-session limitation prevents claiming genuine authentication acceptance.
- Inspect remaining admin setting callers for verification mismatches and report any additional blockers before expanding the fix.

## Purge inspection (read-only)
- Active `rcm-hourly` schedule is `17 * * * *`; app target `/api/public/cron/hourly` invokes `daily-jobs` hourly maintenance.
- `retention_due()` uses `retention.days_after_release` with fallback 90, starting from the later of last upload/report release, excluding internal/client/TEST/purged practices and blocking active audits/parsing/quarantined files.
- Current read found no non-test prospect practice with uploads eligible for a future date calculation. No first practice/date can be named from current data.
- Current source `purge()` only logs a financial-review hold and deletes nothing. Published behavior has not been verified; no job will be executed.

## Boundaries
No database writes, migrations, purge execution, value changes, audit math/RLS changes, prompt changes or publication. If the genuine identity refusal needs SQL, show the SQL and stop.

Awaiting your **go** under the standing pre-code approval rule.