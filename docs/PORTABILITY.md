# Portability Guide: Own Supabase + HIPAA BAA Host

Every portability switch below defaults to today's Lovable Cloud behavior when unset. Audit math, the 13 checks, RLS policies, report numbers, and the Summit TEST golden are untouched.

## 1. Applying `drizzle/migrations/` to a New Supabase Database

`drizzle.config.ts` reads `LOVABLE_DB_MIGRATION_URL`. **Never pass the database password inline on a command line** (it would be stored in shell history). Read it with a masked prompt for that terminal window only, and unset it right after:

The **Session pooler (port 5432)** is the primary connection: the direct host `db.<NEW_REF>.supabase.co` is IPv6-only and often does not resolve. Never use the transaction pooler (port 6543). A fresh empty database is built with `bootstrap/README.md` (run order 00, 05, 10, 20, 30, 40, each `psql -X -1 -v ON_ERROR_STOP=1`); `drizzle-kit migrate` then applies only 0192+.

```bash
# Primary: Session pooler (port 5432, IPv4)
read -rs -p "New Supabase DB password: " DB_PASS; echo
export LOVABLE_DB_MIGRATION_URL="postgresql://postgres.<NEW_REF>:${DB_PASS}@aws-0-<REGION>.pooler.supabase.com:5432/postgres"
unset DB_PASS
bunx drizzle-kit migrate
unset LOVABLE_DB_MIGRATION_URL
```

Only if your network has IPv6, the direct host also works: `postgresql://postgres:${DB_PASS}@db.<NEW_REF>.supabase.co:5432/postgres`.

### Required Step Immediately After Migrations on Any New Project

Disable outbound cron HTTP calls until the new BAA host is live and verified:

```sql
UPDATE app_private.cron_config SET enabled = false WHERE id = 1;
```

Once the new host is live and `/api/public/cron/*` is reachable:

```sql
UPDATE app_private.cron_config
SET base_url = 'https://<NEW_HOST>/api/public/cron/',
    enabled = true
WHERE id = 1;
```

### Migration Portability Inventory (191 applied files, `0000`–`0190`; old files untouched)

| Category | Migrations | Behavior on a standard fresh Supabase project |
| --- | --- | --- |
| **Will fail on an empty DB (live test-org / checksum guards)** | `0135_summit_ledger_reversible_archive.sql`, `0137_reference_rule_table_lockdown.sql`, `0169_ledger_v2_supersession.sql`, `0178_tier1_audit_accuracy_fixes.sql`, `0187_eight_test_workflows_0186_v2.sql` | Guarded by `DO $$ ... RAISE EXCEPTION` checks expecting specific live TEST rows (`Summit` org `5ff58da2-…` with 817 ledger rows / 44 findings MD5; `Az Family Health` org `a1420113-…` and owner profile). On a brand-new empty DB, do not replay 0000–0191: use `bootstrap/README.md` (baseline + config seed + platform objects + journal seed), then `drizzle-kit migrate` for 0192+. |
| **Extensions (`pgcrypto`, `pg_cron`, `pg_net`, `pgmq`)** | `0000`, `0014`, `0030` (used by `0036`, `0087`, `0088`, `0094`, `0099`, `0102`, `0106`, `0165`, `0176`) | Succeeds when run as `postgres` on a Supabase project with `pg_cron`, `pg_net`, and `pgmq` available. Verify `pgmq` is enabled before `0030`. |
| **Trigger on `auth.users`** | `0001_0002_0003_signup_onboarding_baa.sql` | Creates `on_auth_user_created` on `auth.users`. Succeeds as Supabase `postgres` user. |
| **Storage policies (buckets NOT created by SQL)** | `0002`, `0011`, `0021`, `0028`, `0124` | Creates policies on `storage.objects`. Create the private buckets `uploads`, `reference`, and `connector-drop` manually in Storage. Do **not** migrate the 9 `database_export_*` backup buckets as live data. |
| **Realtime publication** | `0013_0014_0016_0017_0018_conversions_guards.sql` | Adds `public.audit_runs` and `public.engine_jobs` to `supabase_realtime` inside `if exists` + `duplicate_object` guards (safe). |
| **`cron.schedule` calls** | `0030` (`audit-worker`), `0041` (`connectors-nightly`), `0045` (`monitoring-review-reminders`), `0048` (`daily-sam`) | Requires `pg_cron` + `pg_net` from `0014`. **Three additional live schedules are NOT in migrations and must be created manually**: `rcm-hourly` (`17 * * * *`), `rcm-monthly-leie` (`0 7 3 * *`), and `staff-mfa-check` (`23 * * * *`). |
| **Hard-coded Lovable cron URL** | `0014_scheduled_jobs.sql` | Initially writes the Lovable URL in `call_app_job()`; overridden by `0191` to read `app_private.cron_config.base_url` and `enabled`. |
| **Function/state guards (`uploads.accept_real = false`, MD5 checks)** | `0087`, `0168`, `0176`, `0177`, `0180`, `0181`, `0182`, `0186`, `0188`, `0190`, `0191` | Pass when migrations run in exact sequential order with `uploads.accept_real = false`. |
| **Fixed UUIDs safe on empty DB** | `0006`, `0011`, `0012`, `0013`, `0043`, `0044`, `0082`, `0085`, `0094`, `0095`, `0097`, `0134`, `0181` | Zero-UUID sentinels, function-body logic, or `UPDATE ... WHERE id IN (...)` matching 0 rows cleanly on an empty DB. |

## 2. Email Provider Portability (Paubox HIPAA BAA)

- Default (unset `EMAIL_PROVIDER`): Lovable managed email (`LOVABLE_API_KEY`).
- Standalone BAA host: set `EMAIL_PROVIDER=paubox` and `PAUBOX_API_KEY`. No `LOVABLE_API_KEY` is required.
- If `EMAIL_PROVIDER=paubox` and `PAUBOX_API_KEY` is missing, delivery fails closed (`EMAIL_NOT_CONFIGURED`) with no silent fallback.
- Zoho ZeptoMail: set `EMAIL_PROVIDER=zeptomail`, `ZEPTOMAIL_API_KEY` (Send Mail token, sent as `Authorization: Zoho-enczapikey <key>`) and optionally `ZEPTOMAIL_API_URL` (default `https://api.zeptomail.com/v1.1/email`, US data centre). A missing key fails closed (`EMAIL_NOT_CONFIGURED`), with no fallback to another provider.
- Supabase Auth SMTP with ZeptoMail: host `smtp.zeptomail.com`, port `587` (STARTTLS), username `emailapikey`, password = the ZeptoMail SMTP token.
- Microsoft 365: set `EMAIL_PROVIDER=microsoft`, `MS_TENANT_ID`, `MS_CLIENT_ID`, `MS_CLIENT_SECRET` and `MS_SENDER_ADDRESS` (Entra app with Graph application permission `Mail.Send`, admin consent, ideally an application access policy limited to the sender mailbox). The app requests a client-credentials token, reuses it until a minute before expiry and calls `POST /users/{sender}/sendMail`. Any missing secret fails closed (`EMAIL_NOT_CONFIGURED`). HTML body only; no `LOVABLE_API_KEY` needed.
- Supabase Auth emails with Microsoft 365: enable the Send Email hook (HTTPS) pointing at `/api/public/auth-email-hook` and store its secret as `SEND_EMAIL_HOOK_SECRET`; no SMTP password is used.
- All registered fixed PHI-free templates, attachment refusal (`EMAIL_ATTACHMENTS_FORBIDDEN`), idempotency keys, and `guardDisclosure` checks remain active.

## 3. Zoho CRM Portability (Direct OAuth)

- Default (unset `ZOHO_MODE`): Lovable connector gateway (`LOVABLE_API_KEY` + `ZOHO_CRM_API_KEY`).
- Standalone BAA host: set `ZOHO_MODE=direct` with `ZOHO_CLIENT_ID`, `ZOHO_CLIENT_SECRET`, and `ZOHO_REFRESH_TOKEN` (optional `ZOHO_ACCOUNTS_URL` default `https://accounts.zoho.com`, `ZOHO_API_URL` default `https://www.zohoapis.com`). No `LOVABLE_API_KEY` is required.
- Applies across all three callers (`crm-sync`, `plan-interest`, `monitoring`) and `/api/public/health` (`zohoStatus` uses read-only `GET /crm/v6/users?type=CurrentUser`). Missing credentials report `not_configured`.
- CRM payloads stay business contact/status only — zero patient data, claims, or dollar amounts.

## 4. Analytics & Monitoring Inventory and Off-Switches

| Service | Where it runs | PHI / payload rule | Standalone BAA host switch |
| --- | --- | --- | --- |
| **GTM (GA4 / Meta Pixel)** | Browser only: `src/lib/tracking.ts` (`loadMarketingTags`), called only from `PublicLayout.tsx` on `/`, `/free-audit`, `/sample-report`, `/security` for signed-out visitors after cookie consent in production. Enforced by `enforceTagScope` (`__root.tsx`) and `dropTagsForPrivateArea` (`PortalLayout`, `AdminLayout`). | Never loads on `/app*`, `/admin*`, `/mfa*`, `/login`, `/signup`, `/reset*`, `/accept-invite`, or for any signed-in user. | Leave `VITE_GTM_ID` set only if marketing pages keep GTM; already blocked on app/auth pages. |
| **Browser Sentry relay** | `src/lib/observability/browser.ts` + `__root.tsx` → `POST /api/public/client-error` → `captureError()` (`observability.server.ts`). No Sentry SDK in browser; `SENTRY_DSN` is server-only. | `src/lib/observability/scrub.ts` strips query strings, drops request bodies, headers, cookies, users, IPs, breadcrumbs, extra/contexts, and redacts emails, phones, long numbers, JWTs, bearer tokens, and PHI keys. | Set `VITE_APP_TRACKING_ON_APP=false` (build env) and `TRACKING_ON_APP=false` (server env) to drop browser error relays from `/app*`, `/admin*`, `/mfa*`, and sign-in/reset/invite pages while keeping marketing pages active. |
| **Server Meta CAPI & GA4 Measurement Protocol** | `sendConversions()` in `src/backend/fns/daily-jobs.server.ts` (reads `public.conversion_payload()`). | Sends only funnel event name, timestamp, SHA-256 hash of practice owner email, click IDs (`fbc`/`gclid`), and UTMs — only when `ad_consent = 'yes'`. Zero patient, claim, or dollar data. | Set `TRACKING_ON_APP=false` (server env) to stop all Meta CAPI and GA4 server calls (rows marked `skipped`). |
| **Lovable editor error hook** | `src/lib/lovable-error-reporting.ts` | Calls `window.__lovableEvents` / `__lovableReportRuntimeError` only when present in the Lovable editor preview. | Automatic no-op outside Lovable preview. |

## 5. Auth Settings Inventory (Recreate on New Supabase Project)

### Observed from current hosted auth config
- **Site URL** (currently `https://rcm-audit.lovable.app`): set to `https://revcontrolai.com` on the new production project.
- **Redirect URL allow-list**: add `https://revcontrolai.com/**` and `https://www.revcontrolai.com/**` (plus your staging domain on staging). Do not carry over `*.lovable.app` or `*.lovableproject.com` preview wildcards to standalone production.
- **Redirect paths used by app code**:
  - `/app/onboarding` (`SignupForm.tsx`)
  - `/reset-password` (`auth-security.server.ts`, `manage-users.server.ts`)
  - `/login` (`auth-security.server.ts` magic link, `Login.tsx` SSO)
  - `/app` (`AcceptInvite.tsx`)
- **OAuth Server / Social Auth**: OAuth server is disabled; no `lovable.auth` or managed Google OAuth. Sign-in uses standard Supabase email/password, magic link, and optional enterprise SAML SSO (`signInWithSSO`).

### Enforced by app code & database (mirror in new Supabase Auth settings)
- **Password policy**: minimum 12 characters, maximum 128 (`src/lib/security-policy.ts`). *Verify manually* in Supabase Auth → Providers → Email: set min length = `12` and enable leaked-password protection if available.
- **Session limits**: 12-hour absolute cap (`ABSOLUTE_SESSION_MS`), 15-minute idle timeout for staff (`admin`, `coder`, `sales`), 60-minute idle timeout for practice users (`src/lib/auth.tsx`), 5-minute step-up proof (`STEP_UP_MS`).
- **Sign-in lockout / rate limits**: DB-backed progressive wait (3→1m, 5→2m, 6→3m, 7–9→15m, 10→locked until admin unlock) + shared-IP guard (`auth-security.server.ts`).
- **MFA (Two-step sign-in)**: TOTP (`supabase.auth.mfa`), mandatory (`aal2`) for all staff (`admin`, `coder`, `sales`), opt-in for practice users, 10-minute pending QR reuse, 10 recovery codes (`src/lib/mfa-policy.ts`, `src/backend/fns/mfa.server.ts`). *Verify manually* in Supabase Auth → Multi-Factor: enable TOTP.
- **Cloudflare Turnstile**: requires `TURNSTILE_SITE_KEY` + `TURNSTILE_SECRET_KEY`. `src/lib/turnstile.server.ts` probes whether Supabase Auth verifies CAPTCHA itself so single-use tokens are not double-spent. *Verify manually* in Supabase Auth → Attack Protection whether you enable CAPTCHA at the Auth layer with the same `TURNSTILE_SECRET_KEY`.
- **Auth SMTP & Email templates** (*verify manually — not readable by agent tools*): configure BAA-covered custom SMTP (e.g. Paubox) on the new Supabase project (`RevControl <noreply@revcontrolai.com>` or `info@revcontrolai.com`), confirm email confirmation is enabled, verify JWT/magic-link expiry settings, and load the PHI-free auth templates from `supabase-source/email-templates/`.

### Current server secrets (names only, 17 configured on Lovable Cloud)
`ANTHROPIC_API_KEY`, `APP_BASE_URL`, `EMAIL_FROM_ADDRESS`, `EMAIL_FROM_NAME`, `EMAIL_PROVIDER`, `EMAIL_REPLY_TO`, `GOOGLE_MAIL_API_KEY`, `LOVABLE_API_KEY`, `LOVABLE_CRON_SECRET`, `PHI_KEY`, `PHI_SALT`, `SAM_API_KEY`, `SENTRY_DSN`, `SIGNUP_IP_SALT`, `TURNSTILE_SECRET_KEY`, `TURNSTILE_SITE_KEY`, `ZOHO_CRM_API_KEY`.

On a standalone BAA host, omit `LOVABLE_API_KEY`, `LOVABLE_CRON_SECRET`, `GOOGLE_MAIL_API_KEY`, and `ZOHO_CRM_API_KEY`; add `PAUBOX_API_KEY` (with `EMAIL_PROVIDER=paubox`), `ZOHO_MODE=direct` + `ZOHO_CLIENT_ID`/`ZOHO_CLIENT_SECRET`/`ZOHO_REFRESH_TOKEN` (if CRM is used), `TRACKING_ON_APP=false` (and `VITE_APP_TRACKING_ON_APP=false`), and the new Supabase `SUPABASE_URL`, `SUPABASE_ANON_KEY`/`SUPABASE_PUBLISHABLE_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`.
## 6. Plain Node.js 22 host (GoDaddy)

- Install `npm install`, build `npm run build`, start `npm start`, Node 22 (`engines`).
- `build` defaults `NITRO_PRESET` to `node-server` (an outside value wins; the Lovable build ignores it), producing `.output/server/index.mjs`.
- `start` runs that file on `HOST` (default `0.0.0.0`) and `PORT` (default `3000`). Vite preview is not used in production, so no allowed-hosts setting applies.
- Build tooling (`vite`, `nitro`, `@lovable.dev/vite-tanstack-config`, `@vitejs/plugin-react`) is in `dependencies` so a production-only install can build.
- `.npmrc` sets `legacy-peer-deps=true` (npm crashes resolving peers without it). There is no npm lockfile, so `overrides` pins `seroval-plugins` and `h3` to the versions in `bun.lock`; a fresh npm install that breaks the build usually means another package drifted and needs the same pin.
- Set the same server secrets as on Lovable plus the `VITE_*` public values at build time. After the address changes, update `VITE_APP_BASE_URL`, `APP_BASE_URL`, `cron_config.base_url` and the Supabase auth email hook URL.
- A signed BAA with the host is required before real patient data is served.

### cPanel Git deployment

The root `.cpanel.yml` invokes `tools/cpanel-deploy.sh`. It requires Node 22, installs and builds before copying anything, then copies only `.output`, `package.json` and `.npmrc` to `$HOME/apps/revcontrol` (outside `public_html`). `CPANEL_APP_ROOT` can override the destination. It never copies `.git`, source files or secrets; it touches `tmp/restart.txt` for Passenger and retains the preceding output as `.output-previous`.

In cPanel → Git Version Control, update the repository, then deploy HEAD. Register the Node.js application using **apps/revcontrol** as its application root, Node **22**, production mode and **.output/server/index.mjs** as the startup file where your panel supports it; otherwise use the host's documented Node launcher with `npm start`. Configure server secrets in the hosting panel and public `VITE_*` values before the build. A YAML file does not itself register a Node app or configure a domain. This script has only been tested with a simulated cPanel account, not a real host.

Reference: https://docs.cpanel.net/knowledge-base/web-services/guide-to-git-deployment/ and https://docs.cpanel.net/cpanel/software/application-manager/.
