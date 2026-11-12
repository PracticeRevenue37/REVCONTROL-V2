# Appeals placeholder repair — NOT APPLIED

`proposed.sql` contains the full replacement function. `undo.sql` contains the exact installed function body captured read-only, with updated undo notes. `proposed.diff` shows the one expression change: `[A-Z_]+` to `[A-Z][A-Z0-9_]*`. Existing ownership, grants, signature, security definer/search path, authorization, length limits and hash-chain audit write remain unchanged. No migration folder was edited.

Placeholders must start with an uppercase letter, followed by uppercase letters, digits or underscores. `{{ICD10}}` remains accepted; `{{2024}}`, `{{2CPT}}` and `{{_ICD10}}` cannot hide numbers. Literal numbers outside valid placeholders remain rejected. This is a syntax check, not a new placeholder-name allowlist; the existing application placeholder validation remains responsible for recognized names. Undo restores the original rule, which rejects `{{ICD10}}` again.

## Checks
- `tests/appeals-placeholder-proposal.test.ts`: exact function-diff guard, four accepted examples and eight rejected examples.
- `synthetic-tests.sql`: twelve expression assertions plus old-rule negative control, prepared for disposable PostgreSQL only. It does not invoke the live save function or write any appeal.
- Local database setup could not start: `runuser: Critical error - immediate abort`. Stopped without retry or project-database fallback. SQL runtime execution and genuine authorized-save acceptance remain **unverified**.
- Combined offline suites with PDF changes: 983 passed, 19 skipped, 0 failed. Changed-code lint: zero errors. Preview compilation: build OK.

## Code-only refusal display
The Appeals service now returns exact known `P0001` refusal messages: `Letter wording may not contain numbers`, `Letter text is not valid`, and `Not allowed`. Unknown messages/codes keep the generic fallback. The existing shared Appeals screen already displays returned errors; no screen restyling or business-rule change is needed. Handler tests verify safe refusals, unknown-error masking and no retry; API tests verify reason propagation and code-only logging.

### November 12, 14:06 UTC verification
- Focused tests: 43 passed. Full configured Vitest: 981 passed, 14 skipped; separate Bun files: 6 passed, 5 skipped. Combined: **987 passed, 19 skipped, 0 failed**.
- Six synthetic browser checks (390/1024/1440, light/dark): exact refusal visible, one intercepted generation request per check, no page errors or overflow. Screenshots inspected. Expected HTTP 400 console resource notices reflect the synthetic refusal. All account/data/service requests were intercepted; no real letter was generated or saved.
- Preview compilation: build OK (14:05:08 UTC).
- SQL runtime assertions and genuine authorized-save acceptance remain unverified; blocked database setup was not retried. The SQL is not applied, so publishing the code alone will explain the refusal but will not repair the installed placeholder rule.
- No database changes, migration changes, flags, email, publication, or real letter writes. No secrets needed. Uploads OFF confirmation supplied by Fiza at 14:04 UTC.

No SQL applied, no actual letter generated/saved, no permissions/flags changed, no publication or email. Applying later requires the standing backup, SQL-go and isolated acceptance process. Existing Appeals letter saving remains broken until the proposal is separately approved and applied.