# Six code-only updates — result

## Delivered

1. `src/pages/portal/RunStatus.tsx` reads only Tier 2 `review_status` fields and displays actual reviewed/total visits, with failed AI attempts identified separately. Engine opportunity/check count and seconds estimate remain for Tier 1 only. Shared counter: `src/lib/documentation-progress.ts`.
2. `src/components/appeals/AppealsWorkbench.tsx` uses shared `appealDaysLeft` for desktop and mobile singular/plural counts. Deadline calculations unchanged.
3. `CorrespondenceModal.tsx` loads practice-scoped locations and account-profile phone, keeps fields editable, and requires confirmation that the phone is the practice's. Multiple locations require selection. Payer addresses are validated and remembered locally by account, selected practice and exact payer string. Async suggestions never overwrite typing. A browser-storage failure warns before continuing without remembering. `contact-preferences.ts` contains formatting/storage helpers; `correspondence.ts` prevents duplicate recipient headings without changing template prose. Admin letters use the selected practice, not the admin's own organization.
4. The synthetic summary connection test was already implemented. Verified its existing shared strict summary tool, one synthetic request, result codes, security gates, fixed-code logging, skip after failed connection ping and UI result rendering. No duplicate code or real AI call added.
5. `src/routes/api/public/cron/$job.ts` calls `monitoring_dispatch_due()` only after authorization, only for hourly work. Records sanitized status/counts in the response and structured logs. Specifically missing endpoint becomes “not installed”; unrelated errors remain failures while sibling work continues. Removed `src/routes/api/public/jobs/monitoring-monthly.ts`. Shared safe-result helper: `src/lib/monitoring-dispatch.ts`.
6. `docs/reviews/2026-11-13-dermatology-laterality.md` records seven nail/eyelid candidates, official/MAC sources and approval requirements. Current MPFS imports lack bilateral-surgery indicators; individual code values remain unverified, not invented. No setting or check enabled.

## Tests

- Full safe local Vitest suite: **1,103 passed, 14 skipped, 0 failed**; 162 test files passed.
- Focused progress/contact/dispatch/correspondence/admin-AI suites initially: **55 passed**; added route-level authorization/continuation tests are included in the full total.
- Added files: `tests/documentation-progress.test.ts`, `tests/appeals-contact-preferences.test.ts`, `tests/monitoring-dispatch.test.ts`, `tests/cron-hourly-monitoring.test.ts`.
- Synthetic intercepted portal checks at **390, 1024 and 1440 pixels** passed: 18/20 progress with five unavailable results; no seconds estimate; singular day; location/phone suggestions; phone confirmation; guarded synthetic download; payer-address readback after reopening; no horizontal overflow; no runtime errors.
- Screenshots inspected for mobile/tablet correspondence and desktop status. Browser tests intercepted all backend/auth/service requests; no production data or real verification was used. Initial synthetic-session/selector failures were test harness issues, corrected before the passing run.
- Latest preview compilation: **build OK**. Existing content-route metadata inspected for status, practice/admin appeals, prompts and the root content page; no homepage edits.

## Not executed / risks

- No database/schema/policy changes, retries, AI calls, ledger actions, report release, schedule mutation or publication. No new secrets required.
- **Do not publish the old-route removal until the approved dispatch SQL is installed and the old monthly schedule is retired.** Read-only schedule metadata showed job 6 `monitoring-monthly` active and targeting the removed URL. Leaving that schedule active after publication would produce 404; absent dispatch SQL means hourly monitoring reports not installed. No fallback bypasses the future monthly run-once guard.
- Saved payer contacts are browser/account/practice scoped, not shared across devices or members. Practice profile has no dedicated mailing-contact fields, so existing contacts are suggestions, not verified practice facts.
- Actual provider behavior/cost and database dispatch atomicity/concurrency/role isolation remain untested. No disposable database was available or needed for this code-only work.
- The laterality proposal is not a verified MPFS-derived enforcement list; individual indicators and policy requirements await coding-lead review. Audit SQL/math and settings remain untouched.

Architecture notes updated in existing AGENTS files; roadmap completed. No SQL to run as part of this code-only task.