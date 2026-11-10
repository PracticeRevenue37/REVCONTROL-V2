# Report access, retention and synthetic chart-review follow-up

## Boundaries
- Real uploads are OFF, verified read-only for this request. Do not change any switch or publish.
- Preserve audit engine SQL, all 13 checks, dollar math, golden inputs, themes and shared styles.
- A and B are revised SQL proposals only; D is a plan only. No SQL application is included in this approval.
- The current-database rehearsal exception replaces the disposable prerequisite only for separately approved SQL after a verified backup. Capture exact definitions, permissions and setting state first; use transaction-contained checks and prepared rollback. Never run irreversible storage or external operations as a rollback test.

## A. Report-access proposal
- Inspect reports, audit runs, existing access policies and viewer/history functions. Compare normal membership access with `can_see_phi` before choosing a predicate.
- Preserve normally superseded published versions; block withdrawn, unpublished and held versions. Explain whether existing columns distinguish these states reliably; propose one explicit column only if necessary.
- Provide complete replacement statements 1–4 and exact rollback, with plain explanations and the affected objects.
- Prepare owner/member/admin/other-practice tests for current, superseded, withdrawn and held reports. Do not apply the RLS exception before these checks pass and separate SQL authorization is received.

## B. Retention proposal and read-only counts
- Capture the current complete `retention_due()` definition and permissions.
- Revise statements 5–7 to exclude service-agreement clients, internal practices and TEST practices. Use 90 days after report release, or last upload when no report has ever been released; document treatment of withdrawn reports and active work before proposing final predicates.
- Show complete audited setting SQL for `retention.days_after_release = 90`, setting rollback and the Admin retention-screen consumer change. Keep that consumer change paired with approved setting application so the screen cannot falsely claim 90 is active.
- Run SELECT-only old/new eligibility counts at the same UTC cutoff. Show eligible TEST names only; all other practices as counts. Purge stays OFF; do not invoke purge functions.

## C. Chart-review candidate and regression
- Inspect the current chart prompt and direct-Anthropic execution path. Prepare inactive v4 with byte-identical v1 prompt text and model `claude-sonnet-5-5`; show exact creation/rollback SQL before any database write. Do not activate or promote it.
- Add strict structured-output validation, one automatic repair attempt and then a fixed-code failure/skip result. Preserve de-identification, existing queue, backoff and disclosure safeguards; never log chart text.
- Build synthetic regression cases from `golden_expected.json` planted overcoding, undercoding and unsupported modifier-25 cases and existing synthetic notes, without altering golden expectations or billing inputs. Ensure positive controls actually cover all three categories.
- Compare v1/v4 only through the authorized direct-Anthropic account. Report precision, recall, completed/failed cases, token usage, cost with verified rates, and p95 with sample size; unavailable measurements remain explicitly unavailable. Do not republish a report to test AI.
- Verify retirement claims against current official evidence: the existing project evidence distinguishes Sonnet 4.5's announced date from 5.5's not-yet-announced exact retirement.

## D. Canonical recovery plan only
- Specify practice + claim + line + finding-type identity, handling for aggregate findings lacking proven line identities, and lossless payment/status/history preservation.
- Show Summit Identified before and a defensible proposed after projection next to the latest stored report total. Do not invent an after value when provenance is incomplete.
- List migration, merge, rollback and tenant/payment/idempotency tests. No cleanup, flag enablement or financial changes.

## E. Report heading only
- Inspect the already-approved desktop/tablet layout before changing it. If still necessary, give the title a usable minimum width and let actions wrap below when space is short, within the Report page only.
- Verify 390/1024/1440 widths in all three themes using synthetic page responses. Keep shared components, theme files, report data and PDF appearance untouched.

## Files, tables and tests
- Documentation: revised SQL/rollback proposals, regression results, canonical-ledger plan, project record and roadmap.
- Pages: portal Report; Admin retention display only with the later paired SQL approval.
- Server code: existing chart-review validation/execution path and its existing regression tooling; read directory rules before editing.
- Tables reviewed: reports, audit_runs, organizations, files, engine_settings, prompt_versions and existing recovery/evidence tables. No new table is planned; any necessary report-state column remains proposal-only.
- Tests: report-access role/state matrix, retention eligibility cases, valid/invalid output and exactly-one-repair behavior, planted-case fixture coverage, existing focused tests and full safe local suite. Separate real provider results from mocked tests and from unrun database tests.

## Approval and delivery
After plan go, perform the safe investigation, proposal and non-database implementation parts. Stop database writes until full SQL, verified backup and separate SQL go are supplied. Deliver revised SQL and explanations, old/new counts, measured regression results or named blockers, changed files and exact test pass/fail/skip counts. No publication.