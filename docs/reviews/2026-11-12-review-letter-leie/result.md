# Code-only result — 12 November 2026

## Changes
- Review queue: exclusion clear, reverse-clear and monthly review no longer invoke republish automatically. A separate modal names practice/report IDs and states release to the client. Cancel/Escape makes no request; pending release remains visible during the current page session. Reports are deduplicated; successful releases are removed before retrying a failed remainder. Existing permissions, step-up, notes and publication checks remain. No actual report was released.
- Appeals: shared template lives in code, not database. Generation and download both strip the stale “submitted before the appeal deadline” sentence when deadline < UTC today. A deadline today is not past. PDF/ZIP downloads sanitize previously saved letters without rewriting their stored text. Amounts, number validation, reports and recoverable estimates remain unchanged. Desktop/mobile warning: “Deadline passed. Add a good-cause explanation if the payer accepts late appeals.” Generate letter stays available.
- LEIE: existing error_code field now records bounded failure code/type/HTTP status, e.g. LEIE_DOWNLOAD_FAILED_ERROR_HTTP_503 or LEIE_DOWNLOAD_FAILED_TYPE_HTTP_NA. No-response HTTP is NA, not invented. Special timeout/small-list control codes stay exact. Failure record is saved before cleanup, and a persistence failure raises LEIE_FAILURE_RECORD_FAILED. Existing Reference page displays ref_datasets.error; Control Center accepts the bounded extended codes. No columns, grants, policies, activation rules, staging data or active list changed.

## Files
src/pages/admin/Exclusions.tsx
src/lib/exclusions.ts
src/lib/appeals/letters.ts
src/backend/fns/appeals.server.ts
src/components/appeals/AppealsWorkbench.tsx
src/backend/fns/refresh-reference.server.ts
src/lib/reference-outcomes.ts
Tests: appeals-letters, appeals-late-handler, exclusion-reversal-ui, leie-diagnostics, leie-cleanup, admin-result-safeguards, and review-release.browser.py.
roadmap.md and this result document.
Root AGENTS.md note could not be saved because it is already at its size budget; existing user-authored rules were not condensed.

## Tests
Final full suite: Vitest 919 passed / 14 skipped; Bun 6 passed / 5 skipped; Python 6 passed. Combined **931 passed, 19 skipped, 0 failed**. Database-dependent golden cases remain skipped, not substituted with production tests. Initial one-test failure was the previous fixed-only error_code expectation; updated to assert the approved encoded failure record, then full suite passed.
Six synthetic intercepted browser combinations: 390/1024/1440 × light/dark. Verified exclusion no-call before confirmation, Escape/cancel, deduplicated release, simulated failed release and retry, monthly cancel/confirm, reverse-clear verification and cancel, visible late warning and enabled Generate letter. No page errors or queue overflow. Expected synthetic HTTP500 occurred only for deliberate retry test. Synthetic JPEG/PNG screenshots remain temporary; no images were added to the app.
Handler tests generated a late letter, extracted downloaded PDF/ZIP text, confirmed absence of false deadline statement and exact $100.00 synthetic amount; no stored-letter rewrite. LEIE failures mocked HTTP403/503, TypeError, TimeoutError, private exception details, persistence failure, existing control codes and owned cleanup. Latest preview build log: build OK.

## Scope and limitations
No SQL/migrations, database writes during tests, reload, audit, real queue decision, actual report release, feature activation, provider calls or site publication. uploads.accept_real read false before work. No secrets needed.
Confirmation protects Review queue app actions; it is not a new database hold and does not block an independently authorized publication path or a later automatic publisher. Keep Summit matches untouched until the ledger fix is ready. Pending release state is page-local; after navigation use the existing organization report publication controls, which already request confirmation/notes.
Public-source failure type is allowlisted, not a claim to know the underlying TLS cause; errors without an HTTP response retain NA. Real hosted LEIE failure persistence was not exercised because no reload was authorized. Actual authenticated queue release was not exercised; all browser data/services were intercepted synthetic fixtures. General WCAG certification was not run. New behavior requires Fiza's publication; nothing was published here.
