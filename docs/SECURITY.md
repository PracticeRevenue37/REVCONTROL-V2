# REVLENS — Security Controls

Scope: REVLENS by UControl Billing (web app, server functions, database, storage).
Audience: penetration testers and HIPAA / BAA reviewers. PRD references: 13.2, 13.3, 16, 18.3; milestone M5.
Last updated: 2026-10-28. Synthetic data only is used for testing; never test against production PHI.

## 1. Identity and access

| Control                            | Implementation                                                                                                                                                                                                                                                                                                            | Where                                             |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| Roles                              | `practice_owner`, `practice_member`, `coder`, `sales`, `admin`, stored in `profiles` and checked server-side (`is_admin()`, `is_org_owner()`, `my_org_id()`). Users cannot change their own role or org (RLS `profiles_self_update`).                                                                                     | migrations 0001, 0012/0013                        |
| Tenant isolation                   | RLS on every public table; practice users see only their own `org_id`; staff access is role-scoped. Restrictive `security_session_max` policy on every RLS table requires a valid, unrevoked session under 12 hours.                                                                                                      | 0001, 0020                                        |
| Staff two-step sign-in (mandatory) | Admin, coder and sales must use an authenticator (TOTP, AAL2). `staff_mfa_required()` always returns true; the former Admin setting was removed and a trigger rejects any attempt to switch it off. `internal_aal_ok()` gates staff data access in the database; route guards send staff to `/mfa` before any admin page. | 0025, 0032, `src/lib/mfa-policy.ts`, `Guards.tsx` |
| Staff MFA removal detection        | Scheduled check ends all sessions and alerts if a staff member removes their authenticator without a one-time, 2-minute admin approval.                                                                                                                                                                                   | 0023                                              |
| Practice two-step                  | Optional; practice owners without it see a dashboard prompt to turn it on.                                                                                                                                                                                                                                                | `TwoStepPrompt.tsx`                               |
| Admin "Reset two-step"             | Admin → Users shows MFA status per user; reset requires admin + fresh step-up, is audit-logged, ends the user's sessions, and an admin cannot reset their own.                                                                                                                                                            | `mfa.server.ts`, `Users.tsx`                      |
| Recovery codes / pending setup     | 10 one-time recovery codes; pending QR setups encrypted server-side (AES-GCM), never in browser storage.                                                                                                                                                                                                                  | `mfa.server.ts`                                   |
| Step-up (re-authentication)        | Sensitive actions (settings, role changes, MFA reset, re-encryption, sign out everywhere, uploads switch) require a TOTP/password proof under 5 minutes old, bound to the session (`security_require_step_up()`).                                                                                                         | 0020                                              |

## 2. Brute-force and abuse protection

| Control                     | Value                                                                                                                                                                                                                                                                                                                                                                                            |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Account lockout             | 5 failed sign-ins within 15 minutes → sign-in paused for 15 minutes (the 6th attempt is refused). The user is emailed (link only, no details) and `account_locked` is written to `security_events`. Keyed by a salted hash of the email, so it reveals nothing about whether an account exists. Admins can unlock early from Admin → Users (step-up required, audit-logged as `unlock_account`). |
| Sign-in throttles           | Per IP 60 / 15 min; per email 40 / 15 min; one attempt in flight per account.                                                                                                                                                                                                                                                                                                                    |
| CAPTCHA                     | Cloudflare Turnstile on every sign-in, sign-in link, password reset and sign-up (free-audit form), verified server-side, when `TURNSTILE_SECRET_KEY` and `VITE_TURNSTILE_SITE_KEY` are set; preview uses Cloudflare test keys.                                                                                                                                                                   |
| Password reset / magic link | Per IP 10 / 15 min; per email 3 / 15 min. Generic responses.                                                                                                                                                                                                                                                                                                                                     |
| Invitations                 | 20 per inviter per hour (practice and staff invites).                                                                                                                                                                                                                                                                                                                                            |
| Other server actions        | Persistent atomic rate buckets (`security_take_rate`) e.g. test email 5/hour.                                                                                                                                                                                                                                                                                                                    |
| Passwords                   | Strong-password rules and leaked-password (HIBP) check.                                                                                                                                                                                                                                                                                                                                          |

## 3. Sessions

- Idle sign-out: 15 minutes for staff, 60 minutes for practice users (warning shown first).
- Absolute maximum: 12 hours, enforced in the database (`security_session_valid()`), not only in the browser; refreshed tokens cannot extend it.
- Settings → Security lists active sessions and offers **Sign out all other devices** and **Sign out of all devices** (step-up required, audit-logged, sessions revoked server-side).
- Sign-out clears cached data and the Audit Guide chat history.

## 4. Transport and browser security headers

Sent on application responses (`src/lib/security-headers.ts`, applied in `src/start.ts`); `/lovable/*` email-preview routes bypass application middleware and authenticate inside their handlers. CSRF filtering still applies only to server functions, not these server routes:

- `Content-Security-Policy`: `default-src 'self'`; scripts from self, Cloudflare Turnstile and Google Tag Manager (public pages, production, consent only); frames only self, Turnstile and the configured booking origin; `object-src 'none'`; `base-uri 'self'`; `form-action 'self'`; `frame-ancestors 'none'`.
- `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`
- `X-Frame-Options: DENY`
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()`
- CSRF protection on server functions (`createCsrfMiddleware`).
- `script-src` has no `'unsafe-inline'`: the framework's inline hydration scripts carry a fresh per-response nonce, and the one authored inline script (theme pre-paint) is allowed by its SHA-256 hash. `style-src` keeps `'unsafe-inline'` for now (inline style attributes from charts/animation). The Vite dev server alone keeps `'unsafe-inline'` for scripts.

## 5. Data protection (PHI)

| Control               | Implementation                                                                                                                                                                                                                                                                                                                                                                        |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Encryption at rest    | Patient account, patient name, date of birth and chart-note text are encrypted in the application with AES-256-GCM (random 96-bit IV) before storage. Hosting storage is also encrypted at rest.                                                                                                                                                                                      |
| Key id per value      | Every row with encrypted PHI stores `phi_key_id` (`claims`, `chart_notes`, `staff_roster`); one id covers all encrypted columns of that row.                                                                                                                                                                                                                                          |
| Key rotation          | Set the new key in `PHI_KEY` with a new `PHI_KEY_ID`, move the old key to `PHI_KEYS_PREVIOUS` (`{"k1":"…"}`), then run Admin → Settings → Security → **Encryption key rotation**. The job is admin-only with step-up, processes batches, only updates rows still on the old key, and records counts only — never plaintext or ciphertext. Remove the old key once nothing is waiting. |
| Patient matching      | Salted SHA-256 hash (`PHI_SALT`), never the raw identifier.                                                                                                                                                                                                                                                                                                                           |
| Masking               | Screens and exports show masked identifiers; full chart notes only for authorised reviewers; each PHI view/download is audit-logged.                                                                                                                                                                                                                                                  |
| AI                    | Only de-identified chart text is sent to the AI service; dollar figures come from SQL, never from AI.                                                                                                                                                                                                                                                                                 |
| Email                 | No PHI or dollar amounts in email bodies; links require sign-in. The signed BAA PDF is the only attachment.                                                                                                                                                                                                                                                                           |
| Logs / error tracking | JSON logs carry request id, role label, function, duration and result code — never names, emails, bodies or file contents. Sentry events are scrubbed before sending; the DSN stays server-side.                                                                                                                                                                                      |
| Files                 | Server-side content validation and quarantine, private storage buckets, signed URLs of 5 minutes or less, CSV formula-injection protection on exports.                                                                                                                                                                                                                                |
| Retention             | Configurable 90-day prospect retention after delivered report and last upload; default-off purge switch. 0194 is UNAPPLIED. Admin approval + fresh verification, transactional data deletion then durable storage retries; immutable report/financial totals and BAA evidence retained; claim-detail reports held.                                                                                                                                                                                                                                                                                                              |
| Uploads switch        | `uploads.accept_real` enforced in `register_file` and the storage policy, not only in the UI.                                                                                                                                                                                                                                                                                         |

## 6. Audit log

- Append-only for every role, enforced in the database: a trigger rejects every UPDATE and DELETE (including the database owner), a statement trigger rejects TRUNCATE, UPDATE/DELETE/TRUNCATE privileges are revoked from `anon`, `authenticated` and `service_role`, and restrictive RLS denies update/delete. Verified on 2026-10-28: a direct delete was refused with `audit_log is append-only`.
- SHA-256 hash chain: each row stores `previous_hash` and `row_hash`; inserts are serialised.
- Daily verification: the hourly job runs `verify_audit_integrity()` once per UTC day; a break records `audit_chain_broken` and emails admins (and Slack when configured).
- Admins can also run verification on demand from the Audit log page.

## 7. Monitoring and alerting

`/api/public/health` (database, storage, AI, email, queue depth). Admin alerts, at most one per type per hour: failed audit runs, queue jobs waiting over 15 minutes, email delivery under 90%, 10+ failed sign-ins on one account in an hour, overdue reference data, AI service errors, audit-chain break. Security events (sign-in success/failure, password reset, MFA added/removed, account locked) are admin-readable only.

## 8. Secrets and environments

- Secrets live only in server environment variables (`PHI_KEY`, `PHI_KEY_ID`, `PHI_KEYS_PREVIOUS`, `PHI_SALT`, email provider keys, `SENTRY_DSN`, `SLACK_WEBHOOK_URL`, `TURNSTILE_SECRET_KEY`, `SAM_API_KEY`, AI key). The browser receives only the publishable database key.
- Missing optional keys switch the feature off and Admin shows it as not connected.
- Development / staging / production are separated (`docs/ENVIRONMENTS.md`); non-production suppresses real email, ad tags and CRM sync.

## 9. Dependencies and change control

- `.github/dependabot.yml`: weekly npm and GitHub Actions update PRs.
- `.github/workflows/security.yml`: `npm audit --audit-level=high` on every PR, push to main and weekly.
- SheetJS is pinned to an official CDN tarball (0.20.3) with a quarterly security-notice reminder in Admin → Reference.
- Database changes are numbered migrations with RLS; staging first, production only on tagged releases (`migrations.yml`).

## 10. Known gaps / for the tester

- Content Security Policy keeps `'unsafe-inline'` for styles only.
- The browser error relay (`/api/public/client-error`) accepts at most 30 reports per minute per IP (salted IP hash, shared database bucket) and refuses bodies over 8 KB; reports are PHI-scrubbed on the server before forwarding.
- Authentication emails (sign-up, reset) use the default sender until the Supabase Send Email hook is enabled.
- The sign-in email hook (`/api/public/auth-email-hook`) accepts only requests with a valid standard-webhooks signature (`SEND_EMAIL_HOOK_SECRET`, 5-minute timestamp tolerance), refuses bodies over 16 KB, sends through Microsoft Graph and logs only the action type and a fixed code.
- Database engine queries are not cancelled when a queued audit job exceeds 5 minutes; the job is marked failed and retried.
- Penetration testing must use the staging environment and synthetic accounts only.

- **Host-injected analytics blocked (2026-10-28):** script-src adds 'strict-dynamic' with the per-request nonce, so only REVLENS's own nonced scripts (and what they load: chunks, Turnstile, consented GTM) run. The hosting platform's ~flock.js page analytics and /__l5e/events telemetry are refused on every page, so nothing is sent to /~api/analytics or /__l5e/trackevents.
