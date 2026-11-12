# Appeals placeholder repair — NOT APPLIED

`proposed.sql` contains the full replacement function. `undo.sql` contains the exact installed function body captured read-only, with updated undo notes. `proposed.diff` shows the one expression change: `[A-Z_]+` to `[A-Z][A-Z0-9_]*`. Existing ownership, grants, signature, security definer/search path, authorization, length limits and hash-chain audit write remain unchanged. No migration folder was edited.

Placeholders must start with an uppercase letter, followed by uppercase letters, digits or underscores. `{{ICD10}}` remains accepted; `{{2024}}`, `{{2CPT}}` and `{{_ICD10}}` cannot hide numbers. Literal numbers outside valid placeholders remain rejected. This is a syntax check, not a new placeholder-name allowlist; the existing application placeholder validation remains responsible for recognized names. Undo restores the original rule, which rejects `{{ICD10}}` again.

## Checks
- `tests/appeals-placeholder-proposal.test.ts`: exact function-diff guard, four accepted examples and eight rejected examples.
- `synthetic-tests.sql`: twelve expression assertions plus old-rule negative control, prepared for disposable PostgreSQL only. It does not invoke the live save function or write any appeal.
- Local database setup could not start: `runuser: Critical error - immediate abort`. Stopped without retry or project-database fallback. SQL runtime execution and genuine authorized-save acceptance remain **unverified**.
- Combined offline suites with PDF changes: 983 passed, 19 skipped, 0 failed. Changed-code lint: zero errors. Preview compilation: build OK.

## Code-only refusal display
The Appeals service now returns exact known `P0001` refusal messages: `Letter wording may not contain numbers`, `Letter text is not valid`, and `Not allowed`. Unknown messages/codes keep the generic fallback. The existing shared Appeals screen already displays returned errors; no screen restyling or business-rule change is needed. Handler tests verify safe refusals, unknown-error masking and no retry; API tests verify reason propagation and code-only logging. Latest verification results are recorded below after execution.

No SQL applied, no actual letter generated/saved, no permissions/flags changed, no publication or email. Applying later requires the standing backup, SQL-go and isolated acceptance process. Existing Appeals letter saving remains broken until the proposal is separately approved and applied.