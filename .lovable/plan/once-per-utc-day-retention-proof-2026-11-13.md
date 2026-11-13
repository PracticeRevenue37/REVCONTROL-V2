# Once-per-UTC-day retention proof

## Change
- Update `logRetentionDryRun` in `src/backend/fns/daily-jobs.server.ts` to check the existing `audit_log` for a `retention_dry_run:` entry in today's UTC interval before inserting.
- If today's entry exists, return `already_logged` without writing another line. Tomorrow's first successful hourly execution may write a new line.
- If the lookup or insertion fails, return a fixed failure code without raw errors; leave the day eligible for a later attempt.
- Keep the existing PHI-free due/held/purged counts, `purged: 0`, hash-chain insertion path and hourly maintenance unchanged.

## Scope
No pages, tables, SQL, RLS, secrets, purge behaviour, audit math or schedules change. No database writes during development, live job calls or publication.

## Tests
Update `tests/retention-dry-run.test.ts` with synthetic cases for first insertion, repeated hourly execution on the same UTC day, UTC midnight rollover (including Karachi date differences), lookup failure, insertion failure and retry eligibility after failure. Preserve count/privacy assertions. Run focused tests and the full existing suite, then check preview compilation diagnostics.

## Technical limitation
The persisted lookup survives hourly requests and server restarts, but a read-before-insert guard is not an atomic uniqueness guarantee for simultaneous job executions. This code-only change prevents normal sequential hourly duplicates; a cross-worker atomic guarantee would require separately approved database support.