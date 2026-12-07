# REVLENS environments (PRD 16.2, 16.3)

|                                                           | development                       | staging                               | production                       |
| --------------------------------------------------------- | --------------------------------- | ------------------------------------- | -------------------------------- |
| Purpose                                                   | your laptop / preview             | test every change with synthetic data | real practices                   |
| Backend                                                   | local or staging project          | its own Supabase project              | the live REVLENS project         |
| `APP_ENV` / `VITE_APP_ENV`                                | `development`                     | `staging`                             | `production` (or unset)          |
| Banner "STAGING – test data only"                         | shown                             | shown                                 | hidden                           |
| Ad tags (GTM)                                             | off                               | off                                   | on public pages after consent    |
| Emails                                                    | only to `STAGING_EMAIL_ALLOWLIST` | only to `STAGING_EMAIL_ALLOWLIST`     | real                             |
| CRM (Zoho) sync                                           | off (rows marked skipped)         | off                                   | on                               |
| Admin → Settings → Feature flags → Seed / Reset test data | available                         | available                             | hidden and refused by the server |

Unset `APP_ENV` always means **production**, so the live site behaves exactly as before.
Never put real patient data in staging. Use only the seeded synthetic practice or files from
`tools/generate_synthetic_data.py`.

## Configuration values

Browser values (public, set as build environment variables or in `.env.<mode>`):

| Name                            | Example                                                  |
| ------------------------------- | -------------------------------------------------------- |
| `VITE_SUPABASE_URL`             | `https://<staging-ref>.supabase.co`                      |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | staging publishable key                                  |
| `VITE_APP_ENV`                  | `staging`                                                |
| `VITE_APP_BASE_URL`             | `https://staging.example.com` (used for canonical links) |
| `VITE_BOOKING_URL`              | staging booking page (optional)                          |
| `VITE_GTM_ID`                   | leave empty on staging                                   |
| `VITE_APP_RELEASE`              | release tag sent with error reports (optional)           |
| `VITE_APP_TRACKING_ON_APP`      | optional: `false` blocks browser Sentry relays on `/app*`, `/admin*`, `/mfa`, and auth pages (marketing pages unchanged) |

Server secrets (set in the backend's secret store, never in files):

| Name                                                                                                   | Staging value                                                                                                         |
| ------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| `APP_ENV`                                                                                              | `staging`                                                                                                             |
| `APP_BASE_URL`                                                                                         | staging site URL (links in emails)                                                                                    |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`                                | from the staging project                                                                                              |
| `EMAIL_PROVIDER`, `EMAIL_FROM_NAME`, `EMAIL_FROM_ADDRESS`, `EMAIL_REPLY_TO`                            | default unset = Lovable managed email; set `EMAIL_PROVIDER=paubox` + `PAUBOX_API_KEY` on a standalone BAA host (see `docs/PORTABILITY.md`) |
| `PAUBOX_API_KEY` (or `RESEND_API_KEY` / `POSTMARK_SERVER_TOKEN`)                                       | Paubox key for HIPAA BAA standalone hosting; no `LOVABLE_API_KEY` needed when `EMAIL_PROVIDER=paubox`                 |
| `TRACKING_ON_APP`                                                                                      | optional: `false` blocks server-relayed browser Sentry on app/auth paths and stops `daily-jobs` Meta CAPI/GA4 events  |
| `STAGING_EMAIL_ALLOWLIST`                                                                              | comma list, e.g. `@revlens.test,qa@ucontrolbilling.com`                                                               |
| `STAGING_TEST_PASSWORD`                                                                                | 12+ characters; password for every seeded test user                                                                   |
| `PHI_KEY`, `SIGNUP_IP_SALT`, `LOVABLE_CRON_SECRET`, `TURNSTILE_SECRET_KEY`                             | **new random values — never copy production's**                                                                       |
| `PHI_KEY_ID` (optional, default `k1`), `PHI_KEYS_PREVIOUS` (optional JSON of old keys during rotation) | see docs/SECURITY.md §5                                                                                               |
| `SENTRY_DSN`                                                                                           | optional — server-only; browser errors are relayed through `/api/public/client-error`. Missing = error reporting off. |
| `APP_RELEASE`                                                                                          | optional release tag (server)                                                                                         |
| `SLACK_WEBHOOK_URL`                                                                                    | optional — admin alerts also post to Slack                                                                            |
| Zoho secrets (`ZOHO_MODE=direct`, `ZOHO_CLIENT_ID`, `ZOHO_CLIENT_SECRET`, `ZOHO_REFRESH_TOKEN`, optional `ZOHO_ACCOUNTS_URL`, `ZOHO_API_URL`) | default unset uses connector gateway; `ZOHO_MODE=direct` uses direct OAuth on standalone hosts (leave unset on staging) |

## 1. Create the staging project (≈15 min)

1. Create a new Supabase project named `revlens-staging` in the same region as production.
2. Note the project ref, the database password, the URL and the publishable key.
3. Auth → URL configuration: set Site URL and redirect URLs to the staging site URL.
4. Auth → Email: use a staging sender or leave the default; auth emails go only to people who sign up on staging.
5. Create a second copy of the app (a remix or a separate deployment) pointing at the staging project
   with the browser values above, and set the server secrets above.

## 2. Run all migrations in order (≈10 min)

Migrations live in `supabase-source/migrations/` and run in filename order (`0001_…` → newest).
`supabase-source/migrations/` is numbered 0001, 0002, ... with no repeats and mirrors, in order, every change applied to the live database (plus `signup_attempts`, which the live database has but was never recorded as a change). CI refuses duplicate numbers. The live (production) database is migrated by Lovable only; no workflow or person may run `supabase db push` against it. Every pull request builds a fresh throwaway database from these files (`ci.yml`).

Automatic (recommended): add the GitHub repository secrets `SUPABASE_ACCESS_TOKEN`, `STAGING_PROJECT_REF`,
`STAGING_DB_PASSWORD`, plus a GitHub _Environment_ `staging`. Every push to `main` that touches migrations
runs `.github/workflows/migrations.yml` against staging. The workflow has no production job, and it skips (does not fail) until all three staging secrets are set.

Manual (first time or offline):

```bash
npm i -g supabase
mkdir -p ci/supabase/migrations
prev=""; k=0; for f in $(ls supabase-source/migrations/*.sql | sort); do
  b=$(basename "$f"); n=${b%%_*}; rest=${b#*_}
  if [ "$n" = "$prev" ]; then k=$((k+1)); else k=0; prev=$n; fi
  cp "$f" "ci/supabase/migrations/${n}$(printf %02d $k)_${rest}"; done
supabase link --workdir ci --project-ref <STAGING_REF>
supabase db push --workdir ci --dry-run
supabase db push --workdir ci
```

Then create the private storage buckets the migrations reference (uploads, reports) if they are not created
by the migrations, and insert the setting `uploads.accept_real = true` if staging should accept test uploads.

## 3. Load test data (≈5 min)

1. Sign up on the staging site, then make that account an admin (insert an `admin` profile role with SQL in the staging project only).
2. Sign in, open **Admin → Settings → Feature flags**, press **Seed test data** and confirm with your authenticator code.
3. You now have "Sunny Dermatology (TEST)" with 240 synthetic claims and users
   `staging+practice-owner@revlens.test`, `staging+practice-member@…`, `staging+coder@…`, `staging+sales@…`,
   `staging+admin@…` (password = `STAGING_TEST_PASSWORD`). Each must set up two-step sign-in on first staff login.
4. **Reset test data** deletes every seeded organization and test user. Seeding again always resets first.

## 4. Promote a change from staging to production

1. Merge to `main` → the workflow applies new migrations to staging.
2. Test on staging with synthetic data only (see checklist).
3. Production database changes are applied by Lovable (never by this workflow or `supabase db push`); confirm the change is live.
4. Publish the production app.
5. Watch the live site and the audit log for 30 minutes; roll forward with a new migration if needed (never edit an applied migration).

## Checklist

- [ ] Staging project created; ref, password, URL and publishable key saved in a password manager
- [ ] Staging app shows "STAGING – test data only" on every page
- [ ] `APP_ENV=staging` set on the server; Zoho secrets **not** set
- [ ] `STAGING_EMAIL_ALLOWLIST` set; a test email to a non-listed address is logged `STAGING_SUPPRESSED`
- [ ] New random `PHI_KEY`, `SIGNUP_IP_SALT`, cron and Turnstile secrets (not production's)
- [ ] GitHub secrets and `staging` environment added
- [ ] Migrations ran on staging without errors (`supabase db push --dry-run` clean)
- [ ] Seed test data works; Reset test data removes it
- [ ] Every role can sign in and sees only what it should
- [ ] Release tag created only after staging tests pass
- [ ] Production checked after publish: no banner, emails and CRM working

## Pull-request CI (`.github/workflows/ci.yml`)

Every pull request runs, and a single REVLENS CI comment is posted/updated with pass/fail per check:

1. **Typecheck, lint, unit tests** – `tsgo`, ESLint on the files changed in the PR (including configured Prettier rules), Vitest + the Bun-only parser tests.
2. **Disposable database** – `tools/ci_db_tests.sh`: `supabase start` in a throwaway folder, applies every `supabase-source/migrations/*.sql`, then `supabase-source/tests/rls_test.sql` (fails on any `FAIL: …` leak), the generated audiology rules test, and `tools/ci_golden_engine.ts` (real parser + `start_audit` + unchanged `run_engine` SQL compared with `golden_expected.json`; fails with `GOLDEN ENGINE FAILED: <metric> <got> (expected <want>)`).
3. **AI regression** (only when chart-review/prompt files change) – `tools/ai_regression.ts` runs the staging chart_review prompt on `tests/fixtures/ai_regression_set.json`; fails below E/M 90% or procedures 95%. Set `PROMPT_VERSION_ID` to test a candidate prompt before activating it.
4. **Staging E2E** – `tools/staging_e2e.py`; creates and removes its own synthetic users. Refuses unless the staging backend has `engine_settings` key `env.is_staging` = `true` (never set this on production).

Repository secrets: `STAGING_APP_URL`, `STAGING_SUPABASE_URL`, `STAGING_PUBLISHABLE_KEY`, `STAGING_SERVICE_ROLE_KEY`, `ANTHROPIC_API_KEY`. Missing required staging configuration now BLOCKS/fails E2E; prompt changes cannot pass without regression. See [CI acceptance and private staging contracts](CI_ACCEPTANCE.md).
