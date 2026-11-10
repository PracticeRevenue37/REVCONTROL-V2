# Separate-project security testing

Run `bun tools/run_security_suite.ts`. It writes `TESTING_REPORT.md` and exits nonzero for FAIL **or BLOCKED**. No production credentials, managed PG variables, current preview, or fallback backend are used.

## Required private environment

- `TEST_SUPABASE_URL`, `TEST_SUPABASE_SERVICE_KEY`: a **separate disposable** hosted project; the service key is only a prerequisite, never used for permission assertions.
- `TEST_PROJECT_IS_DISPOSABLE=1`: explicit destructive-test authorization.
- `TEST_DB_URL`: direct/pooler SQL connection matching that project, needed for transactional SQL (a service API key cannot execute SQL).
- `TEST_APP_URL`, `TEST_APP_BACKEND_URL`: a separately launched app configured exclusively for that test project. The current localhost:8080 and published app are forbidden.
- `TEST_PUBLISHABLE_KEY`: user/anonymous requests, never the service key.
- `TEST_OWNER_EMAIL`, `TEST_OWNER_PASSWORD`: prepared synthetic owner with completed setup/BAA.
- `TEST_LOAD_ACCOUNTS`: private JSON path with 20 distinct prepared owners. Do not commit this file.
- `TEST_SECURITY_FIXTURES`: private JSON path matching the shape below. Do not commit passwords or tokens.

Generate all billing/note fixtures using `python3 tools/generate_synthetic_data.py /tmp/rcm-test-data`. Populate a disposable schema copy first; this suite does not apply migrations or copy production records. Golden/load owners need independent generated uploads and completed setup. Stub outbound email, CRM and external AI in the isolated app; never contact real recipients.

Fixture shape (values are field descriptions, not credentials):

```text
synthetic_generator: "tools/generate_synthetic_data.py"
owner_a, owner_b, no_baa: { email, password, org_id }
internal: [{ email, password, org_id }] # admin, coder, sales at AAL1
report_b, upload_b, upload_b_path, thread_b: existing B-owned fixture IDs/path
```

`tests/integration/tenant-matrix.sql` uses the legacy RLS script's fixed A/B IDs. The existing script rolls its fixtures back, so the matrix requires separately pre-seeded generated fixtures. Missing B rows cause failure, not a false isolation pass. The matrix currently covers org_id SELECT/UPDATE/DELETE and anonymous reads; **INSERT, relation-scoped tables, sales column projections, coder assignment and all-role append-only checks need expansion before full coverage can be claimed**.

IDOR integration checks use real user sessions, verify B-owner positive read controls, swap IDs for A, and try a foreign support insert. Signed URL denial before fresh step-up does not alone prove post-step-up tenant isolation; add verified sessions for that scenario. BAA UI, expired verification, persistent limiter/lockout and complete log/error capture remain pending isolated-app tests. Local auth policy assertions are not substitutes.

Golden/load stages can exceed the runner's ten-minute child timeout. Run each separately with the same `TEST_*` safety values and corresponding `STAGING_*` aliases. No skipped or timed-out stage counts as PASS.

Privacy tests call the real email renderer without sending email. The `verification` case currently invokes fallback rendering, not the hosted Auth verification template. The BAA adversarial signer test deliberately stays red until its privacy failure is fixed in a separately authorized change.
