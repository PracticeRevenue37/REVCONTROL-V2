# Review queue, late appeal letters, and LEIE failure causes

## Scope
Code and synthetic tests only. No new tables, migrations, database writes during testing, real reload, report release, audit, amount changes, or site publication. Real uploads were verified OFF.

## 1. Confirm client report release
- Change `src/pages/admin/Exclusions.tsx` to require a separate explicit release confirmation before any Review queue `republish` call, including clearing/reversing exclusions and monthly review release.
- Name every affected report using practice plus audit/report identifier (and month when available). Explain that confirming releases the report to the client.
- Deduplicate affected run IDs. Cancelling or closing the confirmation makes no publication request; retain a visible pending-release action rather than silently losing it after saving a decision.
- Preserve existing notes, identity verification, permissions, audit logging, hold checks and error handling. Confirmation must not imply that the pending ledger fix is complete: report 8af1b3f4 must not be released during this work.

## 2. Late appeal letters
- The shared template is code-owned in `src/lib/appeals/letters.ts`, not a database template; no template SQL is needed.
- Remove the “submitted before the appeal deadline” sentence for deadlines strictly before today's date; a deadline today is not past.
- Apply the same rule to generation and PDF/ZIP download in `src/backend/fns/appeals.server.ts`, including previously saved letters, without rewriting stored letters or reports. Preserve number/placeholder validation and do not invent a good-cause explanation.
- In `src/components/appeals/AppealsWorkbench.tsx`, show a late-deadline warning asking the user to add a good-cause explanation if the payer accepts late appeals. Keep Generate letter available and all dollar figures unchanged.

## 3. Persist safe LEIE failure diagnostics
- Update `src/backend/fns/refresh-reference.server.ts` and existing failure-history presentation as needed.
- Use the existing failure record's `error_code` field for a bounded, allowlisted failure type and numeric HTTP status; no raw exception message, response body, URL, token or downloaded row is retained.
- Record HTTP status only when a response exists; use an explicit unavailable marker for network/timeout failures. Preserve special failure codes needed by existing activation/retry logic.
- Check the current field constraint and all consumers before choosing the exact compact encoding. If a schema change is unavoidable, stop this item and present SQL rather than applying it.
- Keep cleanup, staging, activation and existing list unchanged. No reload is run.

## Tests and verification
- Synthetic Review queue tests: no republish before confirmation; cancel/close makes zero calls; confirm releases only named, unique runs; saved decision/pending release and failure/retry are retained. Exercise monthly and reverse-confirmation paths too.
- Synthetic letter tests: yesterday/today/future/absent deadline, every category, existing saved letter downloaded after expiry, PDF/ZIP path, and unchanged numeric validation.
- Synthetic LEIE failures: HTTP 403/503, network TypeError, timeout, parse failure, unavailable status, hostile exception text removed, failed-record persistence, and existing special-code behavior.
- Run focused tests, then the full suite with its existing Vitest/Bun/Python runners. Check preview errors and synthetic UI at 390/1024/1440 in existing themes.
- Report changed files, results and unverified real-user paths. No authentic queue decision or database-backed reload is used as a test.

## Approval
Await Fiza's “go” before implementation under the standing house rules.