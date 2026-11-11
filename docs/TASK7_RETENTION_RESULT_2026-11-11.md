# Task 7 — retention save

## Cause and scope
Read-only database inspection confirmed `retention.prospect_days = 90`, uploads OFF, no configured `retention.days_after_release` row and no installed `admin_set_setting_reviewed` function. The card used the latter key and function. Synthetic admin preview reproduction successfully completed verification and then failed at save with PGRST202. This is a confirmed contract mismatch, not proof of the reported genuine-session 42501 cause.

## Fix
`src/pages/admin/AdvancedSettings.tsx` now reads the existing prospect key and calls installed `admin_set_setting`. The existing shared RPC helper owns exactly one authenticator challenge. Server admin/session/proof checks and audit logging remain untouched. No generic reviewed-RPC fallback was added; upload safeguards remain intact.

The database value was not saved or changed. The installed RPC logs the setting action but does not accept a reason argument; richer reason logging remains part of the held safeguard SQL, not silently implemented here.

## Tests
- `tests/api-errors.test.ts`: exact prospect key/90, challenge ordering, cancellation, safe 42501 handling, representative ordinary settings, and existing reviewed-setting contract tests.
- `tests/retention-save.browser.py`: intercepted synthetic admin verification, save90, reload/readback90 and cancelled verification at 390/1024/1440 in light/dark. No hosted requests persist data.
- Focused: 19 passed. Full: 823 Vitest + 6 Bun passed, 9 skipped, zero failed. Skips include isolated database golden tests; no live data tests were substituted.
- Changed TypeScript lint passed; preview compilation OK.

## Purge — read-only
Active job `rcm-hourly`, schedule `17 * * * *` (hourly at minute 17 UTC), maps to `/api/public/cron/hourly`, then `src/backend/fns/daily-jobs.server.ts` hourly maintenance. At the user's 11:14 UTC reference time, the next scheduled check was 11:17 UTC, not a promised deletion time.

Installed `retention_due()` uses `retention.days_after_release` with fallback 90, **not** `retention.prospect_days`. Eligibility is strictly after the later of last upload and last report release plus 90 days, excluding internal, client, TEST and already-purged organizations. Queued/running/scoring/awaiting-notes/QA-pending audits and parsing/quarantined files block eligibility. The read-only candidate query found no eligible-scope practices with uploads; therefore no first practice or date can be named now. Pre-submission files also depend on this same organization eligibility.

Current source `purge()` records `retention_held_financial_review` and returns held without deleting objects, financial rows or reports. Published callback behavior was not verified and no job was called. Changing the prospect setting alone would not alter the installed purge clock; aligning that policy requires separate SQL review, not this code-only fix.

## Remaining blockers
- Genuine admin authenticated verification/save could not be tested: minted preview sessions lack the session claim required by the app. Synthetic interception does not prove server acceptance. The reported 42501 remains unverified.
- “Any admin setting works” cannot be claimed: `src/pages/admin/EngineSettings.tsx` also calls uninstalled `admin_set_setting_reviewed`. Fixing all those reviewed writes requires the held safeguard contract or explicit approval of a narrower replacement, not a generic fallback.
- No migrations, database writes, purge, switches, prompt changes or publication. No secrets needed.
- Root architecture note save was skipped because AGENTS.md is at its size budget; no existing rules were shortened.

Files changed: `src/pages/admin/AdvancedSettings.tsx`, `tests/api-errors.test.ts`, `tests/retention-save.browser.py`, `roadmap.md`, this report.