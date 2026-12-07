# Portability to own Supabase + BAA host (defaults unchanged on Lovable Cloud)

Rules for everything below: no change to audit math, the 13 checks, RLS, report numbers or the Summit golden. Each env switch, when unset, keeps today's behavior. No publishing. Before 0191: you take a backup, I show the final SQL, and I wait for "go".

## 1. Cron target (migration 0191)
- Confirmed today: `public.call_app_job(p_job)` posts to a hard-coded `https://project--…lovable.app/api/public/cron/<job>`. It sends a Bearer token from `app_private.cron_config.token` (id 1), and the route checks that token with `cron_token_ok()`. Current definition MD5: `feefe26bb8e992a8e1897b16f203a2a5`.
- 0191:
  - Adds a nullable `base_url` column to `app_private.cron_config`.
  - Backfills it with the current URL.
  - Replaces the function so it reads `coalesce(base_url, '<current url>')`.
  - The token source does not change. The signature, SECURITY DEFINER, search_path and grants stay the same.
- Draft SQL (not applied):
```sql
DO $$ BEGIN
  IF md5(pg_get_functiondef('public.call_app_job'::regproc)) <> 'feefe26bb8e992a8e1897b16f203a2a5'
  THEN RAISE EXCEPTION 'call_app_job changed; stop'; END IF; END $$;
ALTER TABLE app_private.cron_config ADD COLUMN IF NOT EXISTS base_url text;
UPDATE app_private.cron_config SET base_url = '<current base, incl. /api/public/cron/>'
  WHERE id = 1 AND base_url IS NULL;
CREATE OR REPLACE FUNCTION public.call_app_job(p_job text) RETURNS bigint
LANGUAGE sql SECURITY DEFINER SET search_path TO 'public' AS $f$
  select net.http_post(
    url := coalesce((select base_url from app_private.cron_config where id = 1),
                    '<current base>') || p_job,
    headers := jsonb_build_object('Content-Type','application/json','Authorization',
      'Bearer ' || (select token from app_private.cron_config where id = 1)),
    body := '{}'::jsonb, timeout_milliseconds := 60000) $f$;
```
- Postcheck:
  - The new function hash is recorded.
  - `call_app_job` returns the same URL as before.
  - All 7 schedules stay unchanged.
  - Grants match the baseline.
- On a new host the URL is changed with one `UPDATE app_private.cron_config SET base_url=…`. There are no code edits.

## 2. Email provider
- Confirmed today: Paubox sending already exists in the delivery code (PAUBOX_API_KEY). However, the provider choice always returns "managed" (or Gmail standby), so `EMAIL_PROVIDER=paubox` is ignored.
- Change: `EMAIL_PROVIDER=paubox`, with PAUBOX_API_KEY set, selects Paubox. If it is unset or has any other value, Lovable managed email stays in use. The Gmail standby rule is unchanged.
- The templates, the fixed PHI-free notice copy, idempotency and attachment refusal all stay the same. Paubox sends the same rendered HTML.
- Tests:
  - Selection: unset → managed, paubox+key → paubox, paubox without key → not configured (no silent fallback).
  - The existing PHI/attachment refusal tests stay green.

## 3. Zoho direct OAuth
- Confirmed today: `zoho.server.ts` only uses the connector gateway (LOVABLE_API_KEY + ZOHO_CRM_API_KEY).
- Change: `ZOHO_MODE=direct` uses ZOHO_CLIENT_ID, ZOHO_CLIENT_SECRET and ZOHO_REFRESH_TOKEN. It refreshes an access token at ZOHO_ACCOUNTS_URL (cached in memory until it expires) and calls ZOHO_API_URL `/crm/v6/...`. With the setting unset, the gateway stays as it is.
- Health reports `not_configured` when the selected mode lacks its keys. The lead payload builder is not touched (business contact/status only).
- Tests: mode selection, the request shape for both modes, and that no lead payload contains claim/patient/dollar fields.

## 4. Applying migrations elsewhere (doc only, no edits to old files)
- Command: `LOVABLE_DB_MIGRATION_URL='postgresql://postgres:<pw>@db.<ref>.supabase.co:5432/postgres' bunx drizzle-kit migrate` (the drizzle.config.ts reads that variable).
- Use the direct connection (port 5432), not the transaction pooler.
- I will classify the following files in docs/PORTABILITY.md as safe or needing manual setup, with a reason for each:
  - Files that touch auth/storage/realtime/cron: 0000, 0001, 0002, 0005, 0006, 0011, 0012, 0014, 0020, 0021, 0028, 0030, 0032, 0034, 0041, 0045, 0046, 0048, 0095, 0097, 0124, 0132, 0144, 0151, 0175, 0180, 0181, 0183, 0187.
  - Files with fixed UUIDs or org-specific inserts: 0006, 0011, 0012, 0013, 0043, 0044, 0082, 0085, 0094, 0095, 0097, 0134, 0135, 0137, 0168, 0169, 0178, 0181, 0187.
- Known risks to document:
  - Triggers on `auth.users`.
  - `storage.buckets` inserts (buckets must be created first).
  - `cron.schedule` calls, which need pg_cron and pg_net enabled and the cron token row.
  - Summit/Az synthetic org inserts.
  - Vault and pgmq extensions.

## 5. Analytics and monitoring
- First, I will read tracking.ts, observability/browser.ts, observability.server.ts, daily-jobs (Meta CAPI, GA4) and security-headers to list exactly where each one loads.
- Change: `VITE_APP_TRACKING_ON_APP=false` and the server twin `TRACKING_ON_APP=false` block GTM, GA4, the Meta Pixel and Sentry browser init on `/app*`, `/admin*`, `/mfa` and sign-in pages. Marketing pages stay as they are.
- Default: same as today. If tracking already never loads on the app pages, I will report that and only add the switch for Sentry.
- Sentry: confirm with a test that `scrub.ts` drops request bodies, headers, cookies, users, IPs, breadcrumbs and PHI-like keys (the current code says so; the test will prove it).

## 6. Auth settings inventory (read-only, in docs/PORTABILITY.md)
- I don't have a read tool for the hosted auth configuration (Site URL, redirect list, SMTP, MFA factors, password policy). I will record:
  - What the code requires: redirect paths, internal TOTP/MFA rules from `mfa-policy.ts`, password and session limits from the auth-security code.
  - The Turnstile site key plus TURNSTILE_SECRET_KEY.
  - The known domains: revcontrolai.com, www, rcm-audit.lovable.app and the preview host.
- Items I can't read get marked "verify manually". I will not invent values.

## Technical details
- Files: drizzle/migrations 0191 + supabase-source mirror, `src/backend/fns/email-delivery.server.ts`, `src/backend/fns/_shared/zoho.server.ts`, the tracking/observability init files, docs/PORTABILITY.md, docs/ENVIRONMENTS.md (new env names), AGENTS.md (one rule: hosts and providers come from config, and their defaults match Lovable Cloud), plus tests beside the existing ones.
- Order:
  1. Code and tests for 2, 3 and 5. These have no DB writes and are OFF by default.
  2. Docs for 4 and 6.
  3. 0191 after backup and go.
- Not done: the actual migration to the new project, secret values, and publishing.
