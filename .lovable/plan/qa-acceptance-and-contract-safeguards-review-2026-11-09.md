# QA acceptance and contract safeguards review

## Verified without application changes

- Complete synthetic coder test setup renders the existing QA screen. Keyboard-only A, E, R with a required reason, and N pass at 390/1024/1440 in light/dark/system. The earlier blank-screen artifacts expired; its exact cause remains unproven. Genuine coder permission/persistence acceptance still needs isolated staging and a user-controlled coder session.
- TXT/DOCX inside ZIP pass current intake/safety tests. TEST Tier 2 request `2e95da86-0852-42d1-b39d-8e232a8d0e33` is awaiting notes with 20 encounters and zero saved notes.
- No application code, SQL, switches or publication changes.

## Work after “go” — proposal preparation only

1. Prepare complete, reviewable contract-only SQL with every touched object and no live application. Do not create an applied or placeholder migration.
2. Reuse existing Contracts/LocalityImport/Underpayments pages and `payer_contracts`, `fee_schedules`, `contract_medicare_rates`, `contract_line_calculations`, `contract_benchmarks`, and queues. No new tables by default; justify any required new storage before including it.
3. Separate verified reference provenance, bounded complete export, unsupported-term assessment and queued import from locked calculation paths. If implementation requires changing engine SQL/math or existing RLS, stop and name the conflict.
4. Add a retained synthetic QA browser regression using the demonstrated session/context/MFA/encounter/note fixtures; it must report synthetic-only acceptance and never touch live data. Change the QA page only if a specific application defect is reproduced.
5. Provide exact SQL as a standalone review document, backup/export steps and restore consequences. Wait for a fresh backup confirmation and separate database “go” before any application.

## Tests and release boundary

- Keep every new feature switch OFF; never publish.
- Preserve all 13 checks, engine SQL/math, existing RLS, finished report totals, and Summit golden 130 lines/$861.02.
- Run contract validation and full local tests. Require disposable SQL/golden/role-isolation checks before claiming database acceptance; lack of isolated infrastructure is a blocker, never permission to use live data.
- Genuine coder acceptance remains separate from mocked UI checks.

## Backup plan

- Before database application: export the full database via More → Database → Manage → Settings → Export project data → Export data → Database → Export → Start export. Download from the emailed link or More → Storage and keep a secure off-platform copy.
- Export includes schema/data and user accounts with password hashes. It excludes storage files, secrets, function code, and sign-in provider/API configuration. Download storage files separately from More → Storage; preserve code and configuration separately without exposing secrets.
- Inspect More → Database → Manage → Backups and record the selected UTC timestamp. Daily snapshots cover schema/data only, up to roughly 14 days; inventory has not been verified. No point-in-time or per-table restoration.
- In-place restore: select Restore to this backup and confirm. Post-snapshot writes are permanently lost, schema reverts too, and the database is unavailable for a few minutes. Export the current state first; restoration is not described as reversible.
- An isolated recovery rehearsal uses the export in a separate project the user owns, with providers/API settings reconfigured and sign-in checked. After an in-place restore, check app/schema compatibility before resuming.
