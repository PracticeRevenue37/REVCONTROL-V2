# Requested code-only changes

## Separate test-project suite (waiting for plan approval)
- [ ] Prepare staging-only six-role patient-table/admin-function tests with explicit expected permissions and fail-closed coverage.
- [ ] Prepare synthetic PRD journeys A/B/C including publication, QA second sign-off, agreement-rate readback, test-only email and no CRM.
- [ ] Prepare 20-concurrent audit submission, streaming 100,000-line/1 GB split-file generator and real-parser timing records.
- [ ] Add offline safeguard tests and run instructions; no live access, schema changes or publication.

## WCAG accessibility audit (waiting for plan approval)
- [ ] Audit every requested public/portal page at 390 and 1440 px with axe, populated synthetic portal fixtures, keyboard/focus and 200% zoom checks.
- [ ] Fix presentation-only accessibility findings without changing content rules, authentication, audit math or database state.
- [ ] Rerun checks and save a per-page pass/remaining-items report in docs, distinguishing automated/synthetic checks from manual screen-reader and real-session verification.

## Eight admin alerts (blocked before implementation)
- [ ] Unify email and Control Center alerts with per-issue UTC-day deduplication; waiting for reviewed SQL approval and isolated database tests.
- [ ] Replace overlapping emitters, add eight-condition/concurrency/privacy tests and verify both delivery paths; waiting for the SQL foundation.

## Chart-review correction (approved, completed)
- [x] Limit each worker tick to one visit with a bounded AI timeout and up to three persisted timeout attempts.
- [x] Refresh sample progress and show reviewed/failed/pending counts.
- [x] Test queue budgets, retry exhaustion and synthetic screen refresh; report existing failures without retrying them.

Approved code-only work completed; no database changes or publication.

- [x] Documentation-audit status: actual reviewed-visit progress, no engine count or seconds estimate.
- [x] Appeals: singular/plural day counts wherever displayed.
- [x] Letter contacts: selected existing contact suggestions, editable fields, account/practice/payer-scoped browser reuse, no repeated payer heading.
- [x] Verify existing synthetic summary connection test and result codes; preserve safeguards.
- [x] Hourly monitoring dispatch with safe not-installed result; retire legacy jobs routes in code only.
- [x] Save sourced dermatology laterality candidates for coding-lead review; keep check disabled.
- [x] Run safe local tests and synthetic UI checks; report unverified live integrations and schedule dependency.

Deployment prerequisite (not authorized here): install reviewed monitoring dispatch SQL and retire the active old monthly schedule before publishing the route deletion.