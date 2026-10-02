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

| File | What it does |
|---|---|
| 0001 to 0009 | Schema, signup, BAA, storage, parsing, engines v1, CRM outbox (already run on the demo project) |
| 0010 | Onboarding, uploads, questionnaire, internal org, `bootstrap_admin` |
| 0011 | Full Tier 1 audit pipeline: 12 engines, scoring, report payload |
| 0012 | Tier 2 sampling, chart review, coder QA, Tier 2 scoring, re-audit |
| 0013 | Admin, MFA for staff, team invites, email outbox, retention and deletion |
| 0014 | Server-side ad conversion events |
| 0015 | Scheduled jobs (pg_cron). **Before running it**, store two Vault secrets (see below) |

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

| Secret | Required | Purpose |
|---|---|---|
| `PHI_KEY` | yes | 32-byte key, base64, for encrypting patient fields and chart notes. Generate: `openssl rand -base64 32`. Never change it after data is loaded |
| `PHI_SALT` | yes | Random string for patient hashes. Generate: `openssl rand -hex 32` |
| `APP_BASE_URL` | yes | Site URL used in emails and CRM links, e.g. `https://audit.yourdomain.com` |
| `ANTHROPIC_API_KEY` | for AI | Chart review and report wording. Without it, reports use a template and chart review goes to manual coder review |
| `ANTHROPIC_MODEL`, `ANTHROPIC_REVIEW_MODEL` | no | Override the models set in Admin, then Prompt versions |
| `RESEND_API_KEY`, `EMAIL_FROM` | for email | Transactional email. Without them emails are logged as "skipped" |
| `ZOHO_CLIENT_ID`, `ZOHO_CLIENT_SECRET`, `ZOHO_REFRESH_TOKEN` | for CRM | Zoho CRM lead sync. `ZOHO_ACCOUNTS_URL` / `ZOHO_API_URL` for non-US data centers |
| `BOOKING_WEBHOOK_SECRET` | for booking | Random string. Webhook URL: `https://<project-ref>.supabase.co/functions/v1/booking-webhook?token=<secret>` |
| `SAM_API_KEY` | no | SAM.gov exclusion check (OIG LEIE works without it) |
| `META_PIXEL_ID`, `META_CAPI_TOKEN` | no | Meta Conversions API |
| `GA4_MEASUREMENT_ID`, `GA4_API_SECRET` | no | GA4 Measurement Protocol (import into Google Ads as conversions) |
| `PECOS_DATASET_ID`, `REFERENCE_CPT_SCOPE` | no | Override the CMS PECOS dataset and NCCI import scope |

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

Expected results are in `sample-data/golden_expected.json`, including the headline of **$25,348.95**, denial rates and modifier 25 rates.

For Tier 2, request the documentation audit from the report page and upload `chart_notes.zip`.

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
