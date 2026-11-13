# Six code-only updates

No database changes, AI calls, retries, report release or publication. Real uploads are currently OFF. Audit engines, dollar calculations, ledger, existing access rules and themes stay unchanged.

## What will change

1. **Documentation-audit status**
   - On the audit status page, replace the engine-check progress and seconds estimate with actual visit progress: “X of 20 visits reviewed” for this 20-visit request, using the actual sample size for other requests.
   - Read only visit status/counts, not chart text. Count completed AI attempts consistently with the sample page, and distinguish failed attempts from usable results.
   - Leave ordinary audit progress unchanged.

2. **Appeals day counts**
   - Use “1 day left”; retain “0 days left”, “2 days left” and existing past-deadline handling.
   - Update every appeal count display using the shared formatting path, without changing deadline calculations.

3. **Letter contact details**
   - The practice profile has no dedicated mailing address or practice phone fields. Use Fiza's selected existing-contact suggestions: choose a practice location for the address and confirm the account-profile phone before treating it as the practice phone. Both remain editable; never silently choose among multiple locations or mislabel a personal phone as verified practice contact.
   - Reuse existing contact persistence if available. Otherwise remember entered payer mailing addresses in this browser, keyed by practice and exact payer identity, with validation and safe handling when browser storage is unavailable.
   - With no database changes, new browser storage will not synchronize between devices or accounts. Do not store chart, claim or patient details.
   - Avoid adding the payer name or “Appeals Department” again when those lines already appear in the entered address. Preserve template prose and exact-payer validation in letter downloads.

4. **Admin Test connection**
   - The synthetic summary step already exists in the current code and tests. Verify the complete button-to-result path; fix only any missing behavior.
   - Keep the real summary structured-reply setting, made-up inputs, exact OK/SUMMARY_* or HTTP result codes, admin/authenticator/flag gates and fixed-code audit logging.
   - Do not save to reports or make a real AI call during this work. Preserve the existing skip when the initial connection check fails.

5. **Hourly monthly-monitoring dispatch**
   - Add `monitoring_dispatch_due()` to the authenticated hourly branch of `cron/$job.ts` and record only allowlisted status and numeric run count.
   - If the function is absent, record “not installed” and continue other hourly work. Other failures use a fixed failure code, never raw database error content.
   - Remove the legacy `/api/public/jobs` route files and update relevant application references in the same change. Preserve existing hourly caller authentication.
   - **Deployment dependency:** the old `monitoring-monthly` schedule is still active and targets the route being removed. Its removal, and installation of the proposed dispatch function/run-once guard, are separate database/schedule changes—not authorized here. Do not publish this route retirement until those steps are approved and completed; otherwise the old callback will return 404 and monthly dispatch will remain unavailable.

6. **Laterality review document**
   - Save a sourced dermatology candidate list and review checklist in `docs`, using official MPFS bilateral indicators where available.
   - Current MPFS imports retain the multiple-procedure indicator, not the bilateral-surgery indicator. Do not confuse these fields or invent code-level bilateral values. Mark unverified values and use date-matched official CMS sources for the proposal.
   - Start the review queue with nail/digit candidates 11730, 11732, 11750, 11755 and 11765, plus eyelid candidates 67810 and 67840, each explicitly unapproved pending code/payer-specific evidence.
   - Separate bilateral-payment eligibility from a true RT/LT or other anatomic-modifier requirement. Flag missing indicator data and code/payer/date-specific review needs rather than inventing requirements.
   - Document that the existing generic check accepts any listed anatomic modifier; it cannot enforce the correct modifier for a particular CPT. The proposal does not change that locked engine behavior.
   - No engine changes, settings changes or activation of the laterality check.

## Technical scope

- Pages: documentation run status, appeal workbench/letter dialog, existing admin prompt test display only if incomplete.
- Shared code: appeal correspondence formatting/contact reuse, status-count logic, authenticated hourly dispatch.
- Routes: existing status/admin wrappers as needed; delete legacy jobs routes without changing managed credentials or schedules.
- Database: **no tables added, no migrations applied, no policies changed, no writes performed during verification**. Future monitoring SQL remains review-only.
- Use existing components and packages; no unrelated refactoring or homepage changes.

## Tests and evidence

- Add focused synthetic tests for actual Tier 2 progress and failure counts, practice-profile prefill, exact practice/payer storage isolation, invalid storage handling and duplicate recipient lines.
- Reuse/extend existing AI connection tests for structured summary acceptance/rejection, skip-on-ping-failure and no report writes.
- Add hourly dispatch tests for completed/busy/not-due/already-completed results, missing function continuation, sanitized failures and preserved caller authentication.
- Run affected suites and the full safe local suite; report passed, failed and skipped counts separately.
- Check synthetic status/appeal/dialog views at 390, 1024 and 1440 pixels. No live QA submissions, ledger actions, AI calls or database-backed acceptance tests.
- Show changed files, test results and outstanding schedule/storage limitations after completion.

## Approval

Waiting for Fiza’s **go** before implementation.