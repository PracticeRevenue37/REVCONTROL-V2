# RevControl import check: findings and proposed changes

Nothing was changed. All checks were read-only (file reads, three SELECT queries, a type check).

## 1. Connection files

Confirmed: `.env` (6 lines) and `supabase/config.toml` (1 line) still name the old project `mcqibmwriatitztyacyd`. Both files are tracked in git.

The running preview is NOT using those stale values: the environment this project injects already has the URL, project id and publishable key of `nqybanhbkwngworihnfb`. The files are stale copies from GitHub.

Proposed exact change (public values only):

`.env`
```text
SUPABASE_PROJECT_ID="nqybanhbkwngworihnfb"
SUPABASE_PUBLISHABLE_KEY="sb_publishable_1dqectTcVZmjuHXMzMzNRQ_YkUeffgE"
SUPABASE_URL="https://nqybanhbkwngworihnfb.supabase.co"
VITE_SUPABASE_PROJECT_ID="nqybanhbkwngworihnfb"
VITE_SUPABASE_PUBLISHABLE_KEY="sb_publishable_1dqectTcVZmjuHXMzMzNRQ_YkUeffgE"
VITE_SUPABASE_URL="https://nqybanhbkwngworihnfb.supabase.co"
```

`supabase/config.toml`
```text
project_id = "nqybanhbkwngworihnfb"
```

Caveat: `.env` is normally filled in by the platform from the connected project. If the edit is refused, the fix is to refresh the Supabase connection in project settings, not to force the file.

## 2. Server secrets

| Name | Read by the app | Available here |
|---|---|---|
| SUPABASE_URL | yes | yes, points to nqybanhbkwngworihnfb |
| SUPABASE_PUBLISHABLE_KEY | yes | yes, matches connected project |
| SUPABASE_SERVICE_ROLE_KEY | yes | yes (present; not tested against the database) |
| PHI_KEY | yes | yes |
| PHI_KEY_ID | yes, defaults to "k1" when unset | NOT set |
| PHI_SALT | yes | yes |
| SIGNUP_IP_SALT | yes | yes |
| ANTHROPIC_API_KEY | yes | yes |
| APP_BASE_URL | yes (monitoring, CRM link) | NOT set |
| APP_ENV | yes; unset means production | NOT set |
| Email: EMAIL_PROVIDER | yes, default "managed" | NOT set |
| Email: LOVABLE_API_KEY (managed sending) | yes | yes |
| Email: RESEND_API_KEY | yes (managed path needs it with LOVABLE_API_KEY) | NOT set |
| Email: PAUBOX_API_KEY | only if provider = paubox | NOT set |
| Email: EMAIL_FROM_NAME / EMAIL_FROM_ADDRESS | yes | NOT set |
| TURNSTILE_SITE_KEY | yes | NOT set |
| TURNSTILE_SECRET_KEY | yes | NOT set |
| LOVABLE_CRON_SECRET | yes (scheduled job auth) | yes |

Also read but unset and optional: SENTRY_DSN, SLACK_WEBHOOK_URL, SAM_API_KEY, ZOHO_*, AVAILITY_*, PHI_KEYS_PREVIOUS, LOVABLE_CRON_SECRET_PREVIOUS, STAGING_TEST_PASSWORD.

Points needing your decision, not a code change:
- PHI_KEY_ID: only safe to leave unset if existing encrypted rows were written under "k1". I did not read any PHI tables to check.
- PHI_KEY / PHI_SALT / SIGNUP_IP_SALT are present, but I cannot tell whether they are the same values the old project used. If the new database holds no encrypted rows yet, this does not matter.
- With Turnstile keys unset, the security check does not appear on the published login/signup/reset pages.
- With RESEND_API_KEY unset, managed email reports "not configured".
- LOVABLE_CRON_SECRET here is generated for this project; the token stored in the database cron config may be the old one (see section 4).

## 3. Migrations

- Repo: newest file is `0191_configurable_cron_target.sql`; 192 files (0000 to 0191); journal's last entry is idx 191; `supabase-source/migrations` mirror also has 192.
- Database: `drizzle.__drizzle_migrations` has 192 rows; the newest row's hash equals the SHA-256 of the repo's 0191 file, and the row before it equals 0190.

Confirmed: both end at 0191 and match.

## 4. Other ties to the old Lovable Cloud project

Needs attention:
- `.env.production` and `.env.development`: `VITE_APP_BASE_URL=https://rcm-audit.lovable.app` (drives canonical links).
- `public/sitemap.xml` and `public/robots.txt`: all URLs are `rcm-audit.lovable.app`.
- `src/routes/lovable/email/auth/preview.ts`: sample URL `rcm-audit.lovable.app` (preview text only).
- Database cron target (read-only look): `app_private.cron_config` has `base_url = https://REPLACE-WITH-NEW-HOST/api/public/cron/`, `enabled = false`, token present. Scheduled jobs are therefore off. Turning them on needs SQL (new host + this project's cron token) and your explicit approval; not part of this plan.
- Migrations 0014 and 0191 hard-code the old project's URL as a fallback. Already applied; must stay byte-identical. The fallback is only used if `base_url` is null, which it is not.
- Managed email (`@lovable.dev/email-js`, `/lovable/email/*` routes): depends on this project's email domain setup, which I did not check.

Fine as is:
- Four logo `.asset.json` pointers carry the old project id in their CDN path. Whether those images still load from this project was not tested.
- `tools/` and `tests/` name the old ref and `rcm-audit.lovable.app` on purpose, as forbidden test targets. Note: the new ref `nqybanhbkwngworihnfb` is NOT on that forbidden list, so those guards would not stop a test run aimed at the new live database.

## 5. Does it build

- Type check (`tsc --noEmit`): passes, 0 errors.
- Preview server: started, bundled the client (985 files) and serves `/` with 200.
- Full production build (`vite build`): NOT run, because it writes output files and this is a read-only pass. It is the first step after approval.

## Steps after approval

1. Update the 6 lines in `.env` and the 1 line in `supabase/config.toml` as in section 1.
2. Run the production build and report the result; run the existing offline test suite.
3. Stop there. No SQL, no migrations, no secrets added, no publish.

## Waiting on you (not included above)

- The new public address of the site, to update `VITE_APP_BASE_URL`, sitemap and robots.
- Whether to add `nqybanhbkwngworihnfb` to the forbidden test-target lists.
- Values for the missing secrets (Turnstile, email, APP_BASE_URL, PHI_KEY_ID) added through project secrets.
- Approval and values for enabling the database cron target.
