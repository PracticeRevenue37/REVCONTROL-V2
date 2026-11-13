# Separate test-project tests — preparation only

These scripts have **not** been run against any hosted project. They change no application pages, migrations, existing RLS, audit checks, dollar calculations or Summit golden data. Do not run them in the live project. No publication is authorized.

## Entry points

| Command | Purpose | Required environment |
|---|---|---|
| `python3 tools/test-project-rls.py` | All-role table matrix + every admin function/overload | Exact `APP_ENV=staging`, paired disposable test target, matching private database connection, reviewed fixtures |
| `python3 tools/test-project-journeys.py` | Synthetic PRD journeys A, B and C | Same staging pair, private role accounts, test inbox, cleanup, QA fixture and outbound evidence |
| `bun tools/load_test.ts --staging --runs 20 --accounts …` | 20 simultaneous audit submissions through the existing queue | Same staging pair + 20 distinct prepared synthetic practices |
| `bun tools/synthetic-load-data.ts 100k OUTPUT_DIR` | Exactly 100,000 synthetic claim lines | Exact `APP_ENV=staging`; local only |
| `bun tools/synthetic-load-data.ts 1gb OUTPUT_DIR` | Synthetic set of at least 1 GB in parts ≤50 MB | Exact `APP_ENV=staging`; local only |
| `bun tools/benchmark-claim-parser.ts MANIFEST RESULTS_JSON` | Actual existing CSV reader/mapping timing per 100,000 lines | Exact `APP_ENV=staging`; local only |

All new execution commands and the touched shared target guard reject missing, production, development, or differently capitalized environment values. Pure unit-test imports are not hosted execution. Existing unrelated CI/generator commands have not been rewritten.

## 1. Provision the separate copy first

1. Create the isolated test copy and confirm it has its **own** backend. If isolation fails, stop. Never use live as a fallback.
2. Verify its application configuration has `APP_ENV=staging`, `VITE_APP_ENV=staging`, and the intended test backend. Retain `uploads.accept_real=false`; authorize synthetic test-practice uploads through the existing test-only configuration. If this setup blocks uploads, report BLOCKED; do not flip the live or test real-upload switch in these scripts.
3. Do not copy production secrets, patient data, Summit rows, or production cron credentials. Review saved migrations before replay: scheduled helpers include a hard-coded live destination. Stop schedulers and deny outbound networking in the disposable **SQL** test environment before probing; rollback alone is not a network sandbox.
4. Allowlist only the synthetic account email addresses in the test application's `STAGING_EMAIL_ALLOWLIST`. Route auth email and application email to a private captured test inbox. Set CRM off and block its outbound gateway. Configure a test-only same-origin booking destination.
5. Provide the existing trusted scoped-cleanup adapter described in [CI acceptance](CI_ACCEPTANCE.md). It must verify synthetic provenance/run scope, cancel only test jobs, remove test files/users/rows and verify no leftovers. These scripts do not invent a broad reset or bypass hash-chain protections.
6. Tier 2 execution requires the approved direct AI service configuration and applicable vendor agreements; real test AI calls may incur charges. Without them, B stays BLOCKED. Do not replace the AI result with a fabricated pass.

## 2. Private runner configuration

Set values in the test runner's private secret/environment configuration, not in committed files:

- `APP_ENV=staging`
- `TEST_APP_URL`: isolated test app origin, never live/current preview
- `TEST_SUPABASE_URL`: isolated test backend origin
- `TEST_APP_BACKEND_URL`: exactly the paired backend
- `TEST_PROJECT_IS_DISPOSABLE=1`
- `TEST_PUBLISHABLE_KEY`: test public application key
- `TEST_SUPABASE_SERVICE_KEY`: private test-only administrative credential, used for prerequisite reads, not user permission assertions
- `TEST_DB_URL`: private matching test-project database connection, SQL suite only
- `TEST_JOURNEY_FIXTURES`: absolute path outside checkout to private journey configuration
- `TEST_JOURNEY_RESULTS`: private outcome file

Never paste keys, passwords, MFA secrets, session tokens or private connection strings into chat/results. RLS uses `psql` with its connection passed privately through the environment; runner errors are fixed codes. Hosted credentials are **not needed to prepare or run the offline tests**.

For the existing load command also set `STAGING_APP_URL`, `STAGING_SUPABASE_URL`, and `STAGING_PUBLISHABLE_KEY` to the same test values. Mismatches are refused. Required tools: installed Bun dependencies, Python with requests/Playwright, and `psql` for transactional SQL. The real parser benchmark imports the already-installed application parser; it never calls the ingestion handler.

## 3. Role isolation contract

First inventory the saved source without connecting:

```sh
APP_ENV=staging python3 tools/test-project-rls.py --inventory --output /tmp/test-admin-inventory.json
```

The private reviewed manifest must contain:

- `synthetic_generator: "tools/generate_synthetic_data.py"`
- `outbound_workers_disabled: true`, confirmed externally; the test checks no active `cron.job` rows
- `fixture_sql`: trusted **transaction-local synthetic fixture setup**, inserted before probes, provisioning coherent linked rows, current BAA/details, valid sessions and recent step-up proofs; no production identifiers, policies or outbound operations
- `tables`: every public table mapped to all nine personas, each containing explicit `select`, `insert`, `update`, `delete` expectations (`allow` or `deny`)
- `admin_functions`: every source `admin_*` name mapped to all installed signatures/overloads. Each case supplies `signature`, valid `sql` beginning with SELECT, `postcondition_sql` returning a Boolean, `denial_sqlstates`, and `expected` for every persona. A postcondition must check the actual change/read under the same user, not unconditional `select true`.

Personas: `owner_A`, `member_A`, `owner_B`, `member_B`, `coder_assigned`, `coder_unassigned`, `sales`, `admin`, `anon`. A and B are **new synthetic practices**, not Summit.

Expected access must follow the installed rules, not a guessed blanket role rule. In general patient rows are scoped to practice users, assigned coder and admin; sales/anonymous/other practice must not see them. Published-report, Free-plan, exclusion, chart/QA and server-only restrictions remain separately applicable. Some admin-prefixed read functions have intentionally wider staff access. Declare that exact behavior per signature. If a legacy authorization refusal uses P0001, also provide an exact `denial_messages` allowlist; unrelated business-validation messages must fail.

The runner checks the staging catalog bidirectionally: unknown tables, missing table/persona/action probes, missing signatures and stale signatures block. SQL writes run in an outer rollback transaction and successful probes in rollback subtransactions. Valid authorized calls must pass their postcondition; missing data/function, constraint errors and missing step-up cannot stand in for permission evidence. Declare an exact known authorization denial SQLSTATE per function (many legacy functions use P0001); review the fixture carefully before executing. Arbitrary business failures are not legitimate denial evidence.

```sh
APP_ENV=staging python3 tools/test-project-rls.py \
  --manifest /private/test/rls-fixtures.json --output /private/test/rls-results.json
```

**Known preparation limits:** the existing generic matrix skips some CHECK-constrained tables and uses no-op updates/reinsert attempts for some probes. The strict runner refuses acceptance when coverage/positive writes are missing; coherent recipes and actual changed-value probes must be supplied/reviewed in the isolated environment. Session variants and local permissive-policy negative control remain in existing disposable CI patterns, not automatically executed by this hosted runner. No complete RLS pass is claimed. Do not weaken current policies to turn a failed test green.

## 4. Journeys A, B and C

Private configuration fields:

- `run_tag`, `synthetic_generator`, `storage_key`
- `new_owner`: fresh synthetic `name,email,phone,practice,password`
- `providers`: two generator-matching `name,npi` entries; staging must allow their synthetic NPIs
- `coder` and `admin`: genuine test `name,email,password,totp_secret`, enrolled through normal two-step setup; coder assigned to the newly generated organization
- `email_allowlist`: explicit test address list
- `email_inbox_dir`, `cleanup_script`, `outbound_evidence_file`, `qa_fixture_file`: absolute private paths outside checkout
- `booking_url`: configured same-origin test destination
- `tier2_request_button: "Get the full documentation audit"`

The inbox contains the **actually delivered** owner verification URL under `<owner email>.json` with `to` and `verification_url`. No auto-confirm fallback.

The staged operator/fixture adapter must bind the generated Tier 2 run to four genuine eligible findings in `qa_fixture_file`: `accept`, `edit`, `reject`, `second_signoff`, each with `id,title,encounter_id` (`edit` also `supported`), plus `run_id` and generator marker. The second-sign-off fixture must actually meet the current threshold. The coder must start without previous decisions for an exact expected readback of 4 first decisions, 2 accepted = **50.0%**; admin second sign-off is excluded. Missing eligible AI findings or unavailable verified spans block this assertion rather than causing synthetic outcomes to be inserted into an actual AI report.

- A: signup/verification → wizard profile/location/providers → current BAA → generated 835/charge detail/A/R files → mapping → questionnaire → Tier 1 → published web report → genuine password-gated print/PDF → test booking dialog.
- B: published Tier 1 → Tier 2 request → exactly 20 samples → generated notes/one unavailable → AI terminal statuses → coder/admin QA on every visit → final Next encounter → published Tier 2 payload and QA-complete readback.
- C: two-step coder → QA queue and split note/finding with verified highlight → Accept/Edit/Reject → own second sign-off denied without history change → admin second sign-off persisted → agreement count/rate readback.

The generator's charge detail is copied with unknown headers so mapping is exercised, not skipped by automatic detection. The data rows remain generated. All eligible chart-note content comes from the synthetic generator; expected keys are not uploaded as chart notes.

`outbound_evidence_file` is supplied by an independent private mail/CRM observer, with matching `run_tag`, epoch-second `captured_since`/`captured_until`, all delivered `recipients`, and `crm_attempts:0`. It must cover the whole run and all recipients must match the allowlist. Browser provider blocking alone does **not** prove no server CRM/email delivery.

```sh
APP_ENV=staging python3 tools/test-project-journeys.py
```

**Limits:** never-run UI selectors and fixtures must be validated in the actual copy; locked entitlements, upload availability, AI failures, missing same-origin booking or no eligible QA second-review case may block B/C. A opens the real test booking calendar; an actual booked appointment is not claimed. Browser print-to-PDF is the product's existing PDF path, not a fictitious download response. Full cleanup requires the external adapter; failed cleanup fails acceptance. Staff and owner sign-in do not bypass MFA, CAPTCHA, email verification or BAA.

## 5. Load and parser commands

Create 20 **different** TEST practices through approved staging setup. Each private account row includes `email,password,org_id,synthetic_generator`; normal owner access, profile/providers/current BAA/uploads and test-only upload eligibility must already be ready. No duplicate practice or owner is allowed. No seed/reset is automatically called.

```sh
APP_ENV=staging bun tools/load_test.ts --staging --runs 20 \
  --accounts /private/test/load-accounts.json --output /private/test/load-results.json

APP_ENV=staging bun tools/synthetic-load-data.ts 100k /private/test/claims-100k
APP_ENV=staging bun tools/synthetic-load-data.ts 1gb /private/test/claims-1gb
APP_ENV=staging bun tools/benchmark-claim-parser.ts \
  /private/test/claims-100k/manifest.json /private/test/parse-100k.json
APP_ENV=staging bun tools/benchmark-claim-parser.ts \
  /private/test/claims-1gb/manifest.json /private/test/parse-1gb.json
```

Generation creates valid complete CSV records and repeats headers per part. Units are decimal: **1 GB = 1,000,000,000 bytes; 50 MB = 50,000,000 bytes**, below the existing 50 MiB cap. The full set stops at the next complete record, so the total may exceed 1 GB by less than one record. A private manifest records line/byte counts and SHA-256 hashes; existing files are never overwritten. Reserve sufficient disk and memory on the test runner, not Tiny's live environment.

Parser output records bytes, parsed row count, `parse_ms`, and `ms_per_100000_lines = parse_ms × 100000 / actual_lines`. It measures the actual existing CSV reader plus required-column mapping, **not** writes/encryption/hosted ingestion, and never runs all parts concurrently. A load result is green only for 20 completed audits with published report readback; timeout is 45 minutes. Separately review the under-30-minute product target from recorded timings. Concurrent submission does not increase queue worker concurrency.

After any failed submission, inspect only staging jobs before retrying: some of the 20 may already have been enqueued. No automatic retry or rerun is performed. Use the trusted scoped cleanup for all 20 practices after evidence capture; do not reset unrelated staging rows.

## Offline verification and status

Only pure/local safeguards are permitted here. The focused tests cover environment and live/pairing refusal, missing admin coverage, denial classification, generated CSV bounds/uniqueness, byte constants, parse normalization, account identity/provenance and the 20-start barrier. They do not prove hosted security, AI quality, delivery or journeys.

```sh
bunx vitest run tests/test-target.test.ts tests/staging-load-data.test.ts
python3 -m unittest discover -s tests -p staging_suite_guard_test.py
```

Full hosted A/B/C, RLS, load and 1 GB generation: **NOT RUN**. Missing independent staging setup, reviewed exhaustive fixture manifest, session/BAA/QA recipes, mail observer and scoped cleanup are blockers, not passes. No SQL migration or new secret in this project is required; test SQL statements are prepared for the separate disposable backend only. Obtain separate approval before any missing schema changes.

### Preparation verification (13 November 2026)

- Focused offline tests: **22 passed, 0 failed** (15 TypeScript + 7 Python).
- Python syntax checks: **3 passed**. Local preview compilation signal: **build OK**.
- Full existing test suite: **not run**; no overall suite count claimed.
- No hosted backend/app call, audit start, AI call, email, CRM call, migration, feature-switch change or publication performed.
- Files: shared target guard and its tests; `tools/{staging_suite_guard.py,test-project-rls.py,test-project-journeys.py,load-test-rules.ts,load_test.ts,synthetic-load-data.ts,benchmark-claim-parser.ts,playwright_journeys.py,staging_e2e.py,run_security_suite.ts,AGENTS.md}`; `tests/{staging-load-data.test.ts,staging_suite_guard_test.py}`; this runbook and roadmap. Existing application code, policies and engine SQL were not edited.
- Exhaustive permission fixtures remain incomplete, not certified. The strict runner blocks rather than using missing/invalid positive controls as a pass. A/B/C selectors, staged publication and load behavior remain unverified until isolated execution.