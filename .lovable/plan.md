# End-to-end test readiness on revcontrolai.lovable.app

Nothing here changes code. Every step is either SQL or a dashboard action that you run yourself. All findings come from read-only checks made today (code, SELECTs, and public GETs on the published site).

## 1. What each step of the flow depends on

| Step | Background jobs | Email | Turnstile |
| --- | --- | --- | --- |
| Practice sign-up | No | **Blocks.** Sign-in service requires email confirmation (auto-confirm is off) | Does not block |
| Sign-in, setup wizard, BAA signing | No | Not needed to proceed (notices only) | Does not block |
| Admin marks the practice as Test | No | No (needs your authenticator) | No |
| 837/835 upload | **Partly.** A single file is handed to the server by the browser; ZIP members and any file left waiting are picked up only by the minute worker | Notice only | No |
| Start audit and run it | **Blocks.** The audit is put on the queue and only the minute worker takes work off it | No | No |
| Scoring and report creation | **Blocks.** Same queue | No | No |
| "Report ready" and other notices | **Needs the hourly job** to send queued email | Needs a working sender | No |

Details behind the table:

- **Background jobs.** Seven schedules exist and are active, but four of them and the minute worker go through `call_app_job`, which makes no call while `enabled = false`. The cleanup parts of the minute job are pure SQL and already run: a file stuck in processing for 10 minutes is failed, and overdue audits are cancelled. So today an audit would be queued, never picked up, and later cancelled.
- **Email, sign-up.** The confirmation message is sent by the sign-in service, not the app. Without SMTP it uses the built-in sender, which Supabase documents as limited to a few messages an hour and to your own team's addresses. I could not read this project's SMTP or CAPTCHA settings from here; they are in the Supabase dashboard under Authentication.
- **Email, app notices.** With no `EMAIL_PROVIDER` secret, the app uses Lovable managed email, which is not set up for this project, so sends will fail and stay recorded as failed. One message is already waiting in the outbox. The flow does not wait on these.
- **Turnstile.** The published site serves an empty site key, so no widget is shown and the server skips the check with a warning. The 5-per-hour sign-up limit per address still applies. Two cautions: adding an `APP_ENV=production` secret without both Turnstile keys would make sign-up, sign-in and reset refuse every request; and turning on CAPTCHA in the Supabase dashboard without keys would do the same.
- **Test practice requirement.** With `uploads.accept_real = false`, uploads are accepted only for a practice marked Test, and the setup wizard stops at the BAA for any other practice.
- **Not confirmed:** whether a Test practice's report is published automatically or held for admin release. The project rules say Test/demo queues stop after scoring for admin review, so expect to release it from the admin screen.

## 2. SQL to point the scheduler at the published site

Run once, in the Supabase SQL editor.

```sql
BEGIN;

DO $pre$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.engine_settings
                 WHERE key = 'uploads.accept_real' AND value = 'false'::jsonb) THEN
    RAISE EXCEPTION 'STOP: real uploads are not confirmed OFF';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM app_private.cron_config
                 WHERE id = 1 AND length(token) = 64) THEN
    RAISE EXCEPTION 'STOP: scheduler token missing or unexpected';
  END IF;
END $pre$;

UPDATE app_private.cron_config
SET base_url = 'https://revcontrolai.lovable.app/api/public/cron/',
    enabled  = true
WHERE id = 1;

-- shows no secret: only the address, the switch and the token length
SELECT id, base_url, enabled, length(token) AS token_length
FROM app_private.cron_config WHERE id = 1;

COMMIT;
```

Switch off again:

```sql
UPDATE app_private.cron_config SET enabled = false WHERE id = 1;
```

Check afterwards (read-only):

```sql
SELECT status_code, count(*) FROM net._http_response
WHERE created > now() - interval '70 minutes' GROUP BY 1;
```

Expect 200 or 202. A 401 means the token does not match; a 404 means the address is wrong.

**Where the token comes from.** It was generated at random inside this database by bootstrap step `30_platform_objects.sql` and is stored only in `app_private.cron_config.token`. It was never copied from the old project. The database sends it as a Bearer header; the app checks it by asking the database (`cron_token_ok`). No app secret is involved, and `LOVABLE_CRON_SECRET` is not used by these jobs. I confirmed the published address refuses a call without a token (401).

**What starts running once enabled:**

- Every minute, only when work is waiting: upload and audit worker.
- Hourly at :17: sends queued email (including the one already waiting), CRM push, ad conversions, admin alerts.
- Daily 15:30 UTC: SAM.gov list load. Daily 02:15 UTC: data connectors. 3rd of the month 07:00 UTC: OIG list reload (about 80,000 rows).

These write reference data and attempt real email, because an unset `APP_ENV` is treated as production (no recipient allow-list).

## 3. Safest way to create a test practice owner without confirmation email

Recommended: create the user through the sign-in service's admin API with the email already confirmed and the practice details attached. This is the same method the project's own staging tools use. The existing sign-up trigger then creates the practice and the owner profile exactly as a real sign-up would; no rows are written by hand.

Run from your own machine, with the service role key taken from the Supabase dashboard into a local variable (never pasted into chat):

```bash
curl -X POST "https://nqybanhbkwngworihnfb.supabase.co/auth/v1/admin/users" \
  -H "apikey: $SERVICE_ROLE_KEY" \
  -H "Authorization: Bearer $SERVICE_ROLE_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "<your-mailbox>+lab@<your-domain>",
    "password": "<12+ characters>",
    "email_confirm": true,
    "user_metadata": {
      "full_name": "Upload Lab Owner",
      "phone": "555-0100",
      "practice_name": "Upload Lab TEST",
      "specialty": "<a value from the sign-up form>",
      "provider_count": "3",
      "pm_system": "<a value from the sign-up form>",
      "terms_accepted": true,
      "contact_consent": false
    }
  }'
```

Then:

1. Sign in as admin, open the new practice, and switch on Test (needs your authenticator code). This is what allows uploads while real uploads are off.
2. Sign in as the test owner and go through the setup wizard with synthetic files only.

Why this over the alternatives:

- Turning off "Confirm email" in the dashboard affects every sign-up on the public site while it is off.
- Inserting into the sign-in tables by SQL skips password hashing and identity rows, and is easy to get wrong.
- The dashboard's "Add user" button cannot attach the practice details, so no practice or profile would be created.

Use an address you control, so later notices do not go to a stranger once email is working.

## Not checked

- SMTP and CAPTCHA settings of the sign-in service (dashboard only).
- Whether a single uploaded file completes without the minute worker; I traced the code path but did not run it.
- Accepted values for specialty and PM system; take them from the sign-up form.
