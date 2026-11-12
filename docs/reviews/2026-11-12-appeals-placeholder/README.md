# Appeals placeholder repair — NOT APPLIED

`proposed.sql` contains the full replacement function. `undo.sql` contains the exact installed definition captured read-only. `proposed.diff` shows the one expression change: `[A-Z_]+` to `[A-Z0-9_]+`. Existing ownership, grants, signature, security definer/search path, authorization, length limits and hash-chain audit write remain unchanged. No migration folder was edited.

The accepted placeholder syntax matches the existing application verifier. It allows digits inside uppercase/underscore placeholders, including `{{ICD10}}`; it does not allow literal numbers outside them. Malformed or lowercase placeholders containing digits remain rejected. This is a syntax check, not a new placeholder-name allowlist; the existing application placeholder validation remains responsible for recognized names.

## Checks
- `tests/appeals-placeholder-proposal.test.ts`: 9 passed, including exact function-diff guard, three accepted examples and five rejected examples.
- `synthetic-tests.sql`: eight expression assertions plus old-rule negative control, prepared for disposable PostgreSQL only. It does not invoke the live save function or write any appeal.
- Local database setup could not start: `runuser: Critical error - immediate abort`. Stopped without retry or project-database fallback. SQL runtime execution and genuine authorized-save acceptance remain **unverified**.
- Combined offline suites with PDF changes: 983 passed, 19 skipped, 0 failed. Changed-code lint: zero errors. Preview compilation: build OK.

No SQL applied, no actual letter generated/saved, no permissions/flags changed, no publication or email. Applying later requires the standing backup, SQL-go and isolated acceptance process. Existing Appeals letter saving remains broken until the proposal is separately approved and applied.