# Auth email templates (paste into Supabase Dashboard)

These are the exact templates set in the RevControl Supabase project on 2026-12-08.

Go to **Authentication → Emails → Templates**, open each template, set the subject, paste the whole HTML file into the body (**Source** tab), and save.

| Dashboard template | Subject | File |
| --- | --- | --- |
| Confirm sign up | Welcome to RevControl - please confirm your email | confirm-signup.html |
| Reset password | Reset your RevControl password | reset-password.html |
| Magic link | Your RevControl sign-in link | magic-link.html |
| Change email address | Confirm your new RevControl email | change-email.html |
| Invite user | You're invited to RevControl | invite-user.html |

## Custom SMTP with Zoho ZeptoMail (BAA required before real use)

1. In ZeptoMail: add and verify the domain `revcontrolai.com` (DKIM and CNAME records in GoDaddy DNS), then create an SMTP password for a Mail Agent.
2. In Supabase: **Authentication → Emails → SMTP Settings → Enable custom SMTP**: sender `info@revcontrolai.com`, sender name `RevControl`, host `smtp.zeptomail.com`, port `587`, username `emailapikey`, password = the ZeptoMail SMTP password.
3. Save, then raise **Authentication → Rate Limits → emails per hour**.
4. Sign up with a test address and confirm the branded email arrives from info@revcontrolai.com.

Never paste the SMTP password or API key into chat, Lovable or the repo.

App emails are sent by the app server with `EMAIL_PROVIDER=zeptomail` and `ZEPTOMAIL_API_KEY`. The sender `RevControl <info@revcontrolai.com>` and reply-to `info@revcontrolai.com` are set in `src/backend/fns/email-delivery.server.ts`.

## Microsoft 365 with OAuth (no SMTP password)

App emails: set `EMAIL_PROVIDER=microsoft`, `MS_TENANT_ID`, `MS_CLIENT_ID`, `MS_CLIENT_SECRET`, `MS_SENDER_ADDRESS`.

Sign-in emails: the app renders the templates in `src/lib/email-templates/` itself, so the HTML files in this folder are not pasted anywhere.

1. Publish the app so `/api/public/auth-email-hook` is live.
2. Supabase: **Authentication → Hooks → Send Email hook**, type HTTPS, URL `https://<published host>/api/public/auth-email-hook`, generate the secret.
3. Save that whole secret (starts `v1,whsec_`) as `SEND_EMAIL_HOOK_SECRET` in the project secrets, then enable the hook.
4. Custom SMTP can stay off. Test sign-up, password reset, invite, sign-in link and email change.
