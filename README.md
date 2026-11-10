# RCM Audit Platform

Free Tier 1 revenue audit and paid Tier 2 documentation audit for medical practices (dermatology first).
Built to the PRD: public site, client portal and internal admin (sections 12.1 to 12.3), 12 rule-based
audit engines, AI chart review with coder QA, reports, CRM sync, email, ad conversions, retention and deletion.

- **Frontend:** React 18, TypeScript, Vite, Tailwind, React Router, Recharts
- **Backend:** Supabase (Postgres + Row Level Security, Auth with MFA, Storage, Edge Functions, pg_cron)
- **AI:** Anthropic Claude, used only for chart review and report wording. All dollar figures come from SQL rules.

## Folder layout

```
src/
  pages/public     home, free audit signup, sample report, security, legal, login, reset, MFA, invite
  pages/portal     dashboard, setup wizard, BAA, upload center, column mapping, questionnaire,
                   audits, run status, report, Tier 2 chart notes, settings
  pages/admin      dashboard, organizations, org detail, report preview, QA queue, QA review,
                   exclusion review, reference data, engine settings, prompts, users, audit log
  components       ui (buttons, cards, tables...), layout, report sections, practice editors, upload
  lib              Supabase client, API helpers, auth + idle timeout, formatting, tracking
supabase/
  migrations       0001 to 0015, run in order
  functions        11 Edge Functions (one index.ts each)
tools/
  generate_synthetic_data.py   synthetic test data with known expected results
```

## 1. Database

Open Supabase Dashboard, then SQL Editor, and run the migrations in order.

| File         | What it does                                                                                    |
| ------------ | ----------------------------------------------------------------------------------------------- |
| 0001 to 0009 | Schema, signup, BAA, storage, parsing, engines v1, CRM outbox (already run on the demo project) |
| 0010         | Onboarding, uploads, questionnaire, internal org, `bootstrap_admin`                             |
| 0011         | Full Tier 1 audit pipeline: 12 engines, scoring, report payload                                 |
| 0012         | Tier 2 sampling, chart review, coder QA, Tier 2 scoring, re-audit                               |
| 0013         | Admin, MFA for staff, team invites, email outbox, retention and deletion                        |
| 0014         | Server-side ad conversion events                                                                |
| 0015         | Scheduled jobs (pg_cron). **Before running it**, store two Vault secrets (see below)            |

Vault secrets for 0015 (SQL Editor; values from Project Settings, then API):

```sql
select vault.create_secret('https://<project-ref>.supabase.co', 'project_url');
select vault.create_secret('<service_role key>', 'service_role_key');
```

Enable the `pg_cron` and `pg_net` extensions under Database, then Extensions, if 0015 reports they are missing.

**First admin:** sign up once through the site with your staff email, then run:

```sql
select public.bootstrap_admin('you@yourcompany.com');
```

Log out and back in. Staff accounts must set up an authenticator app (MFA) before any admin screen opens.
Invite coders and sales from Admin, then Users.

## 2. Edge Functions

Deploy with the Supabase CLI from the project folder:

```bash
supabase login
supabase link --project-ref <project-ref>
supabase functions deploy parse-file run-audit tier2 chart-review crm-sync send-email \
  manage-users refresh-reference daily-jobs get-download-url
supabase functions deploy booking-webhook --no-verify-jwt
```

If the demo project still has the old `generate-narrative` function, delete it: `run-audit` now writes the narrative.

### Secrets

Set these under Edge Functions, then Secrets (or `supabase secrets set NAME=value`). Never put them in the frontend.

| Secret                                                       | Required    | Purpose                                                                                                                                       |
| ------------------------------------------------------------ | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `PHI_KEY`                                                    | yes         | 32-byte key, base64, for encrypting patient fields and chart notes. Generate: `openssl rand -base64 32`. Never change it after data is loaded |
| `PHI_SALT`                                                   | yes         | Random string for patient hashes. Generate: `openssl rand -hex 32`                                                                            |
| `APP_BASE_URL`                                               | yes         | Site URL used in emails and CRM links, e.g. `https://audit.yourdomain.com`                                                                    |
| `ANTHROPIC_API_KEY`                                          | for AI      | Chart review and report wording. Without it, reports use a template and chart review goes to manual coder review                              |
| `ANTHROPIC_MODEL`, `ANTHROPIC_REVIEW_MODEL`                  | no          | Override the models set in Admin, then Prompt versions                                                                                        |
| `RESEND_API_KEY`, `EMAIL_FROM`                               | for email   | Transactional email. Without them emails are logged as "skipped"                                                                              |
| `ZOHO_CLIENT_ID`, `ZOHO_CLIENT_SECRET`, `ZOHO_REFRESH_TOKEN` | for CRM     | Zoho CRM lead sync. `ZOHO_ACCOUNTS_URL` / `ZOHO_API_URL` for non-US data centers                                                              |
| `BOOKING_WEBHOOK_SECRET`                                     | for booking | Random string. Webhook URL: `https://<project-ref>.supabase.co/functions/v1/booking-webhook?token=<secret>`                                   |
| `SAM_API_KEY`                                                | no          | SAM.gov exclusion check (OIG LEIE works without it)                                                                                           |
| `META_PIXEL_ID`, `META_CAPI_TOKEN`                           | no          | Meta Conversions API                                                                                                                          |
| `GA4_MEASUREMENT_ID`, `GA4_API_SECRET`                       | no          | GA4 Measurement Protocol (import into Google Ads as conversions)                                                                              |
| `PECOS_DATASET_ID`, `REFERENCE_CPT_SCOPE`                    | no          | Override the CMS PECOS dataset and NCCI import scope                                                                                          |

`SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are provided by Supabase automatically.

### Reference data

In Admin, then Reference data, load:

- the OIG LEIE list (downloads automatically, and refreshes monthly);
- the NCCI PTP and MUE tables, and the ICD-10-CM code file, from CMS;
- the Medicare physician fee schedule.

Until they are loaded, the affected checks show as "skipped" in reports.

## 3. Frontend

```bash
npm install
cp .env.example .env.local     # fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
npm run dev                    # http://localhost:5173
npm run build                  # production build in dist/
```

Deploy `dist/` to Vercel, Netlify or Cloudflare Pages, and set the same `VITE_*` variables there.
`vercel.json` already makes every path serve `index.html` on Vercel (on Netlify, add a `/* /index.html 200` redirect).
To keep using Lovable, push this folder to the GitHub repository connected to the Lovable project.

In Supabase, go to Authentication, then URL Configuration, and add the site URL. Also add these redirect URLs:
`/app/onboarding`, `/reset-password`, `/accept-invite`.

## 4. Test with synthetic data

```bash
python3 tools/generate_synthetic_data.py      # writes sample-data/
```

Sign up as a practice with 2 dermatology providers:

- Dr Alice Smith, NPI 1111111111;
- Dr Bob Lee, NPI 2222222222.

These test NPIs are fake, so the check-digit warning is expected.

Upload the CSV files (or `claims_837p.txt` and `remittance_835.txt`) and run the audit.

Expected results are in `docs/golden_expected.json` (single source; the generator copies it), including the headline of **$25,348.95**, denial rates and modifier 25 rates.

For Tier 2, request the documentation audit from the report page and upload `chart_notes.zip`.

## 5. Automated tests (PRD 16.3)

None of these change the app. Anything marked STAGING must never be pointed at the live site.

| Test                                                        | What it checks                                                                                                                                                                                                                                                                              | How to run                                                                                                                                                                                                                                                               |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `tests/parsers.test.ts`                                     | 835, 837P and CSV parsers on the golden synthetic data: row counts, billed total, denied lines                                                                                                                                                                                              | `bun test ./tests/parsers.test.ts` (no backend needed)                                                                                                                                                                                                                   |
| `tests/no-client-run-audit.test.ts`                         | Browser code never calls run-audit or holds a service key                                                                                                                                                                                                                                   | `bun test ./tests/no-client-run-audit.test.ts`                                                                                                                                                                                                                           |
| `tests/engine_golden.test.ts` (STAGING)                     | Loads the synthetic files into a test practice, runs a Tier 1 audit, compares claim lines, denial rate, modifier 25 rate, A/R and underpayments with `golden_expected.json` exactly; the headline is checked within the recoverable-denial window (appeal deadlines depend on today's date) | `RUN_STAGING_TESTS=1 STAGING_APP_URL=... STAGING_SUPABASE_URL=... STAGING_PUBLISHABLE_KEY=... STAGING_OWNER_EMAIL=... STAGING_OWNER_PASSWORD=... bun test ./tests/engine_golden.test.ts` (skipped otherwise). The owner must be a test practice with setup and BAA done. |
| `supabase-source/tests/rls_test.sql` (STAGING)              | Practice users cannot read other orgs; sales cannot read PHI; coders see only assigned orgs; anonymous users see nothing                                                                                                                                                                    | `psql "$STAGING_DB_URL" -v ON_ERROR_STOP=1 -f supabase-source/tests/rls_test.sql` - ends with `RLS TESTS PASSED`; runs in a transaction that is rolled back                                                                                                              |
| `supabase-source/tests/audiology_rules_test.sql`            | Each of the 8 audiology rules fires on the fictional hearing practice with the expected count and dollars (regenerate with `python3 tools/generate_synthetic_data.py`, file in `sample-data/hearing/`)                                                                                      | Run it in the database SQL editor; it always rolls back and reports `AUDIOLOGY RULES PASSED` or `FAILED` in the error message                                                                                                                                            |
| `supabase-source/tests/run_engine_safe_error.sql` (STAGING) | Engine failures never leak raw errors                                                                                                                                                                                                                                                       | `psql "$STAGING_DB_URL" -f supabase-source/tests/run_engine_safe_error.sql`                                                                                                                                                                                              |
| `tools/load_test.ts` (STAGING)                              | Starts 20 audit runs at once, reports how many finished and the slowest time                                                                                                                                                                                                                | `bun ./tools/load_test.ts --staging --accounts staging-accounts.json` - refuses to run without `--staging`                                                                                                                                                               |

The AI evaluation (coder agreement per prompt version, E/M target 90%, procedures 95%) is on **Admin → Prompts** and uses existing QA decisions only.

## Security rules

- Only the anon key goes in the frontend. The service role key and all secrets stay in Supabase.
- Use synthetic data only until vendor BAAs are signed and the security review is done.
- Every PHI view, download and change is written to the audit log.
- Staff use MFA. Idle sessions sign out after 15 minutes for staff and 60 minutes for practices.
- Ad tags load only on public pages, only after cookie consent, and never send health data.

## Before going live (not code)

The company has to handle these:

- **Vendor BAAs:** Supabase (Team plan with HIPAA add-on), Anthropic (zero data retention), Resend or another email provider, and any hosting that touches PHI.
- **Legal text:** healthcare counsel reviews the BAA, Privacy Policy and Terms. The current text is a marked draft.
- **Security:** a penetration test and a HIPAA risk assessment.
- **Licences:** an AMA CPT licence for CPT descriptions.
- **Coding staff:** certified coders for Tier 2 QA.
- **Accounts and keys:** API keys and accounts for Anthropic, Zoho, Resend and SAM.gov, plus the booking tool.
