# All email through Microsoft 365 (info@revcontrolai.com)

No SQL, no migration, no schema change. No change to templates' wording, the outbox table, audit math, RLS or reports. Nothing is published by me.

## What exists today (confirmed by reading the code)

- App emails all go through one function, `deliver()`, in `src/backend/fns/email-delivery.server.ts`. It picks the provider from `EMAIL_PROVIDER` (managed by default, `paubox`, `zeptomail`, standby `gmail`).
- Before any provider is called, `deliver()` already enforces: registered template only, content must match the template byte for byte, an idempotency key is required, staging allow-list, and a disclosure guard. Failures return a fixed code only.
- Attachments are refused for every provider today (`EMAIL_ATTACHMENTS_FORBIDDEN`), including zeptomail and paubox. "Same as zeptomail/paubox" therefore means Microsoft also refuses attachments. Say so if you want that changed; it is a separate privacy decision.
- The queue, retries (3 attempts) and dedupe keys live in `send-email.server.ts` and the database, outside the provider code. They need no change.
- Sign-in emails have six RevControl templates in `src/lib/email-templates/` (signup, invite, magic link, password reset, email change, verification code). They are currently wired only to the Lovable managed handler at `/lovable/email/auth/webhook`.
- `standardwebhooks` is already installed.
- The health check reports email as ok / degraded / not configured, but does not name the provider.

## 1. App emails: `EMAIL_PROVIDER=microsoft`

New file `src/backend/fns/_shared/microsoft-graph.server.ts` (shared by app and sign-in emails):

- `microsoftConfigured()`: true only when `MS_TENANT_ID`, `MS_CLIENT_ID`, `MS_CLIENT_SECRET` and `MS_SENDER_ADDRESS` are all set, the tenant and client ids look like ids, and the sender is a valid address.
- `graphToken()`: client-credentials request to `login.microsoftonline.com/{tenant}/oauth2/v2.0/token` with scope `https://graph.microsoft.com/.default`. The token is kept in memory and reused until 60 seconds before it expires. Concurrent callers share one request.
- `graphSendMail({ to, subject, html, replyTo })`: `POST https://graph.microsoft.com/v1.0/users/{sender}/sendMail` with an HTML body, one recipient, reply-to `info@revcontrolai.com`, `saveToSentItems: false`. Fixed host, redirects not followed, timeout. On a 401 the cached token is dropped and the send is tried once more with a fresh token.
- Returns only fixed codes (`PROVIDER_REJECTED_<status>`, `EMAIL_TOKEN_FAILED`, `PROVIDER_UNAVAILABLE`). Response bodies are read and discarded. Nothing logs the secret, the token, the address or the message.

`src/backend/fns/email-delivery.server.ts`:

- `emailProvider()` returns `"microsoft"` when `EMAIL_PROVIDER=microsoft`.
- `providerConfigured("microsoft")` uses `microsoftConfigured()`; a missing secret fails closed with `EMAIL_NOT_CONFIGURED`, no fallback to managed email.
- One new branch in `deliver()` that calls `graphSendMail`. All existing checks run before it, unchanged.

Two honest differences from ZeptoMail:

- Graph's simple send takes one body. The HTML is sent; Exchange creates the plain-text copy itself. The stored plain text is still validated, just not transmitted.
- The From name is whatever the mailbox is called in Microsoft 365, so set the mailbox display name to "RevControl".

## 2. Sign-in emails: `/api/public/auth-email-hook`

New file `src/routes/api/public/auth-email-hook.ts` (POST only):

1. Read the raw body. Verify it with `standardwebhooks` and `SEND_EMAIL_HOOK_SECRET` (the `v1,whsec_` prefix Supabase adds is stripped). Bad or missing signature, or missing secret: 401, nothing sent.
2. Validate the payload: recipient address, `email_action_type` one of signup, invite, magiclink, recovery, email_change, reauthentication.
3. Build the link as `{SUPABASE_URL}/auth/v1/verify?token={token_hash}&type={email_action_type}&redirect_to={redirect_to}`. This is the same link form Supabase sends today, so the pages users land on do not change. The link must be https.
4. Email change follows Supabase's documented rule: the new address gets `token_hash`; when a second hash is present, the current address gets `token_hash_new`.
5. The verification-code email shows the code only, no link.
6. Render the existing template with the existing subject from `AUTH_NOTICES` and send with `graphSendMail`.
7. Reply `200 {}` on success. On failure reply with the error shape Supabase expects and a fixed code only. Log one line: action type and code, never the address, link or token.

The staging allow-list applies here too, so a non-production copy cannot email real people.

The old `/lovable/email/auth/webhook` route is left in place and unused.

## 3. Health check

`src/backend/fns/_shared/health.server.ts`: add `emailProvider` to the result (`microsoft`, `zeptomail`, `paubox`, `managed`). Email shows `not_configured` unless all four Microsoft secrets are set. Only the provider name is exposed, never a secret name's value or the sender address.

## 4. Tests and checks

- `tests/microsoft-delivery.test.ts`: selected only by `EMAIL_PROVIDER=microsoft`; each missing secret gives `EMAIL_NOT_CONFIGURED` with no network call; token requested once and reused across two sends; refreshed after expiry; one retry on 401; request goes to the right URL with the right body; rejection returns a fixed code without the address; attachments, altered content and missing idempotency key are refused; nothing logged contains the secret or body.
- `tests/auth-email-hook.test.ts`: valid signature sends; wrong signature, stale timestamp and missing secret give 401 and no send; link built correctly for each of the five link types; email-change sends to the right addresses; code email has no link; provider failure returns the fixed error shape.
- Health test: provider name and the "all four secrets" rule.
- Then the full Vitest, Bun and Python suites and the production build, with counts.

## Files

New: `src/backend/fns/_shared/microsoft-graph.server.ts`, `src/routes/api/public/auth-email-hook.ts`, `tests/microsoft-delivery.test.ts`, `tests/auth-email-hook.test.ts`.

Changed: `src/backend/fns/email-delivery.server.ts`, `src/backend/fns/_shared/health.server.ts` (and its type and test), `docs/PORTABILITY.md`, `docs/SECURITY.md` (new public endpoint), `supabase-source/email-templates/README.md`, `docs/PROJECT_RECORD.md`, `AGENTS.md` (one rule line).

Migration: none.

## What you set up

Microsoft Entra (one time):

1. App registration, single tenant. Note the tenant id and client id.
2. API permissions: Microsoft Graph, Application permission `Mail.Send`, then Grant admin consent.
3. Create a client secret and note its expiry date; it must be renewed before then.
4. Recommended: an Exchange application access policy so this app can send only as info@revcontrolai.com. Without it, `Mail.Send` allows sending as any mailbox in the tenant.
5. info@revcontrolai.com must be a real mailbox (user or shared), display name "RevControl".

Secrets in this project (I open the secure form after approval; you type the values):

- `MS_TENANT_ID`
- `MS_CLIENT_ID`
- `MS_CLIENT_SECRET`
- `MS_SENDER_ADDRESS` = info@revcontrolai.com
- `SEND_EMAIL_HOOK_SECRET` (the whole value Supabase shows, starting `v1,whsec_`)
- `EMAIL_PROVIDER` = microsoft

Supabase dashboard, Authentication, Hooks, Send Email hook:

- Type: HTTPS
- URL: `https://revcontrolai.lovable.app/api/public/auth-email-hook`
- Generate secret, copy it into `SEND_EMAIL_HOOK_SECRET`
- Enable. Custom SMTP can stay off; once the hook is on, Supabase stops sending sign-in emails itself.

Order matters: publish the new code and add the secrets first, enable the hook last. If the hook is enabled before the endpoint is live, every signup and password reset fails.

## Risks

- Supabase waits about 5 seconds for the hook. If Microsoft is slow or down, signup, reset and invite return an error to the user instead of sending late. There is no queue for sign-in emails.
- Graph has no idempotency key. A send that times out after Microsoft accepted it can be sent twice on retry, the same as ZeptoMail today.
- Microsoft 365 mailboxes have sending limits (about 10,000 recipients a day, 30 messages a minute). Fine for testing; watch it at volume.
- `APP_ENV` is unset here, which means production: once the secrets are in and the scheduler is on, queued emails go to real addresses.
