# Paubox sender handoff

**Draft for counsel review** · 20 November 2026.

## Implemented in preview

`src/backend/fns/email-delivery.server.ts` supports Paubox beside Gmail, Postmark and Resend, through the same disclosure guard and HTML/plain-text templates. The fixed Paubox From is `RevControl <info@revcontrolai.com>` and Reply-To is `info@revcontrolai.com`. Requested BAA attachments preserve exact stored bytes. Provider bodies are not logged or returned; errors use fixed codes.

Endpoint: `https://api.paubox.com/v1/email/messages`, Bearer authorization, documented `data.message` payload and `reply-to` header. An accepted message requires `data="Service OK"` and a source tracking identifier; API acceptance is **not** proof of inbox delivery.

Credentials were requested through the secure form, but it was declined. No key was saved, no sender configuration was changed, no provider test was sent and no claim of verified Paubox delivery is made. A hostname is not required by the current official shared-endpoint API; the earlier progress message mentioning one is superseded by the provider documentation.

## Configure and test safely

1. In the company Paubox account, confirm the agreement/service scope, add/verify `revcontrolai.com`, and create a key with Email API scope for that domain. Verify mailbox/reply handling and SPF/DKIM/DMARC with the mail/DNS owners; adding code does not establish any of these.
2. Supply `PAUBOX_API_KEY` through the secure form when ready. Keep the current `EMAIL_PROVIDER` unchanged. Do not set `PAUBOX_VERIFIED=true` before confirmed delivery.
3. Using the existing authenticated admin email-test service, submit a synthetic template with `provider="paubox"` and `to="revlensucontrolbilling+paubox-20261120@gmail.com"`. The handler retains server Admin and rate-limit checks. The Paubox test refuses the bare Gmail inbox, other domains and header injection; it does not switch the normal sender or drain the outbox.
4. Outside production, put that exact destination in `STAGING_EMAIL_ALLOWLIST` before testing. Hosted Auth mail has separate settings and is not changed by this provider option.
5. Check provider acceptance and actual inbox receipt, From/Reply-To, correct HTML/text, no PHI/dollars and no duplicate. Record approved evidence privately; do not copy credentials/message bodies into logs.
6. Only after confirmed receipt and explicit activation approval configure `EMAIL_PROVIDER=paubox` and `PAUBOX_VERIFIED=true` securely. Selecting Paubox without both verification and a key resolves to Gmail. Gmail credentials remain available as the pre-verification fallback.
7. Never auto-resend a timed-out/rejected Paubox attempt through Gmail: an uncertain send may already have reached the recipient. Missing/unusable Gmail configuration also fails closed. Reverting the selected sender needs a separate controlled decision.

## Scope and limits

Operational support is now `info@revcontrolai.com` in shared email/report contacts and sample report/PDF output. The Gmail sender's mailbox remains the current configured address, but its display name is RevControl. Existing legal contact text and signed BAA artifacts are intentionally unchanged. Saved historical artifacts are not rewritten. Auth templates, Paubox domain/mailbox/BAA and real delivery remain unverified.

Official API references: https://docs.paubox.com/email-api/messages · https://docs.paubox.com/email-api/attachments · https://docs.paubox.com/email-api/quickstart . No Paubox-specific package was added.