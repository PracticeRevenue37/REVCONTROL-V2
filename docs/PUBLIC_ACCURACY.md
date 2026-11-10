# Public accuracy and login recovery — 2026-10-29

## Changes

- Security page uses the requested BAA sentence, not a comprehensive de-identification claim.
- Homepage statistics: about 30 minutes, up to 1 business day; two specialty rule packs (Dermatology and Audiology). Hero and FAQ already give this timing.
- Disabled status flag produces “Status page coming soon”; the flag was not changed.
- Login discards tokens after every response, including non-JSON/network failures. Widget resets remount, invalidating old callbacks. Failed challenges retain one automatic retry and manual retry, with a same-origin new-tab login link.
- Auth warning descendants inherit warning tokens instead of overriding them with grey text.

## Verification

- 21 tests passed across turnstile-loader, sam-turnstile, auth-security and product-operations.
- `python3 tests/turnstile-login.browser.py` passed: initial verification gate, synthetic success, non-JSON failure reset, stale-callback rejection, one automatic retry, manual recovery; no account sign-in or database writes.
- Public status, Security, homepage and login inspected at 390/1024/1440; no horizontal overflow, no page errors. Status response was intercepted with the actual disabled-flag response shape.
- Warning contrast: 6.20:1 light and 7.72:1 dark, above AA 4.5:1. Full manual accessibility certification not performed.
- Latest automatic compilation: build OK. Relevant leaf metadata inspected and already app-specific.

## Evidence and limitations

Chart review sends decrypted `deidentified_enc` through `buildUserMessage` to direct Anthropic in `src/backend/fns/chart-review.server.ts`. Ingestion applies regex redaction in `tier2.server.ts`, not comprehensive HIPAA de-identification; exact date of service also appears in context. Direct-only signed Anthropic BAA is the standing user-confirmed requirement. Contract coverage and deployed provider configuration were not independently verified; code does not itself validate a signed provider contract. No chart text was sent during these checks.

Two packs are seeded in source migrations 0009 and 0019; dropdown specialties do not establish implemented packs. No live patient queries or rule edits were made.

The cloud-browser screenshot shows a challenge failure but no specific error code. Safe recovery defects are corrected, not proof that Cloudflare accepts that browser. Genuine human-challenge login, production key/hostname settings and embedded-browser classification remain unverified; anti-framing and server CAPTCHA checks are unchanged.

## Files / SQL / secrets

App files: `src/pages/public/{Home,Security,Status,Login}.tsx`, `src/components/Turnstile.tsx`, `src/styles.css`.
Other files: `tests/turnstile-login.browser.py`, `AGENTS.md`, `roadmap.md`, this report, project preference memory.
SQL/migrations: none. Secrets added/required for these edits: none. Audit engines/math unchanged. Not published.
