# Production on Fly.io (Node, iad) — plan

Lovable preview stays as it is: every change below only applies when the build runs outside the Lovable sandbox.

## 1. Is the build tied to Cloudflare?
- No wrangler config, no `@cloudflare/vite-plugin`, no `cloudflare:` imports anywhere in `src`.
- No Workers-only APIs: no `caches`, no env bindings. `EdgeRuntime.waitUntil` is only an optional check in `start-audit.server.ts`, `run-audit.server.ts` and `refresh-reference.server.ts`. When it is missing, which is the case on Node, the code waits for the work to finish instead.
- The only Cloudflare link is `@lovable.dev/vite-tanstack-config`. Outside the sandbox it adds TanStack Start, React, Tailwind, path aliases and `VITE_*` injection, plus Nitro with `defaultPreset: "cloudflare-module"`. It ignores `NITRO_PRESET` only inside the sandbox. A laptop or Docker build therefore honours `NITRO_PRESET=node-server` (Nitro 3.0.260603-beta supports `defaultPreset`).
- `vercel.json` is a leftover SPA rewrite and is unused by Fly. Leave it alone.

## 2. Node build
- `NITRO_PRESET=node-server npm run build` (or `bun run build`), then `node .output/server/index.mjs`. It listens on `PORT` (default 3000) and `HOST`.
- No `vite.config.ts` change is needed. A fallback, only if the env var is ignored: `nitro: process.env.LOVABLE_SANDBOX ? undefined : { preset: "node-server" }`.
- Step 1 of the work: do one local Docker build, start it, open `/api/public/health` and one SSR page, and check that `.output/server` contains no `cloudflare` references.

## 3. New files
`Dockerfile`:
```text
FROM node:22-slim AS build
WORKDIR /app
COPY package.json bun.lock ./
RUN npm i -g bun@1 && bun install --frozen-lockfile
COPY . .
ARG VITE_SUPABASE_URL VITE_SUPABASE_PUBLISHABLE_KEY VITE_SUPABASE_PROJECT_ID VITE_APP_ENV VITE_APP_TRACKING_ON_APP
ENV NITRO_PRESET=node-server NODE_ENV=production
RUN bun run build

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production PORT=8080 HOST=0.0.0.0
COPY --from=build --chown=node:node /app/.output ./.output
USER node
EXPOSE 8080
CMD ["node", ".output/server/index.mjs"]
```
- `.dockerignore`: `node_modules .output .git .env* .lovable supabase supabase-source drizzle bootstrap docs tests backend-handoff tools *.md`. `.env*` must be excluded so no secret enters the image. `VITE_*` values come only from `--build-arg`.
- `fly.toml`: `app = "revcontrol"` (name is your choice), `primary_region = "iad"`, `[http_service] internal_port = 8080, force_https = true, auto_stop_machines = "off", auto_start_machines = true, min_machines_running = 2`, `[[http_service.checks]] GET /api/public/health interval 30s timeout 5s grace_period 20s`, `[[vm]] memory = "1gb"` (PDF and ZIP work runs in memory). Use `fly scale count 2` once.
- Health caveat: `/api/public/health` returns 503 when status is `down`. If the database is down, Fly marks both machines unhealthy. That is acceptable, or use a plain-200 check on `/` instead.

## 4. Node vs Workers in server code
- `report-pdf.server.ts` / renderer: pdf-lib + fontkit with fonts bundled as TS modules. No file system, works on Node.
- Anthropic: `AbortSignal.timeout` / `AbortSignal.any` (Node 20+). The 30s retry cap and the chart budget are unchanged. Workers' wall-clock limit is gone on Node, so long calls now run to their own timeouts. This is better, not worse.
- PHI encryption, hashes and HMAC use global `crypto.subtle` (built into Node 22). Same results, so existing ciphertext stays readable as long as `PHI_KEY`/`PHI_SALT` are the same values.
- `fetch` with AbortSignal: native undici in Node 22, OK.
- File system: none at runtime.
- Uploads: files go from the browser straight to storage, not through the app server. Server bodies are small (assistant images capped at 4 MB, client errors 8 KB). Node has no 100 MB Workers body cap, so there is no regression.
- In-process background work: without `waitUntil`, `run-audit` answers only after the work finishes. The audit queue worker (cron → `/api/public/cron`) already does the heavy work. Confirm the 60s cron timeout against real job length.
- Cron: `call_app_job` in the new database must point `cron_config.base_url` at the Fly URL. Keep `enabled=false` until Fly is live.

## 5. Turnstile — risk found
- siteverify runs in `src/lib/turnstile.server.ts` (`verifyTurnstile`, `authTurnstileOk`, plus the admin secret probe). Callers: `src/routes/api/signup-check.ts` (sign-up/invite) and `src/backend/fns/auth-security.server.ts` (login, sign-in link, reset).
- **Today the check is skipped when `TURNSTILE_SECRET_KEY` or `TURNSTILE_SITE_KEY` is missing:** `authTurnstileOk` returns true and signup-check only logs a warning. Sign-up and login are NOT blocked; only rate limits apply.
- Proposed fix (needs your go): in `turnstile.server.ts`, when `APP_ENV` is production (or unset) and a key is missing, the check fails, so sign-up and login answer 503. Preview and test hosts keep the Cloudflare test keys. Add one test per rule.

## 6. Server environment variables
Required: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` (or `SUPABASE_ANON_KEY`), `SUPABASE_SERVICE_ROLE_KEY` (privileged), `PHI_KEY`, `PHI_KEY_ID`, `PHI_SALT`, `SIGNUP_IP_SALT`, `TURNSTILE_SECRET_KEY`, `TURNSTILE_SITE_KEY`, `APP_BASE_URL`, `APP_ENV`, `ANTHROPIC_API_KEY`, and one email provider: `EMAIL_PROVIDER` plus `PAUBOX_API_KEY` or `ZEPTOMAIL_API_KEY`/`ZEPTOMAIL_API_URL`. The default managed provider needs `LOVABLE_API_KEY`, which will not exist on Fly.
Optional: `PHI_KEYS_PREVIOUS`, `ANTHROPIC_BASE_URL`, `APP_RELEASE`, `SENTRY_DSN`, `SLACK_WEBHOOK_URL`, `SAM_API_KEY`, `PECOS_DATASET_ID`, `REFERENCE_CPT_SCOPE`, `BOOKING_WEBHOOK_SECRET`, `TRACKING_ON_APP`, `META_PIXEL_ID`, `META_CAPI_TOKEN`, `GA4_MEASUREMENT_ID`, `GA4_API_SECRET`, `ZOHO_MODE`, `ZOHO_CLIENT_ID`, `ZOHO_CLIENT_SECRET`, `ZOHO_REFRESH_TOKEN`, `ZOHO_ACCOUNTS_URL`, `ZOHO_API_URL`, `ZOHO_CRM_API_KEY`, `STAGING_EMAIL_ALLOWLIST`, `EMAIL_GMAIL_FALLBACK_ENABLED`, `GOOGLE_MAIL_API_KEY`, `POSTMARK_SERVER_TOKEN`, `RESEND_API_KEY`, `AVAILITY_CLIENT_ID`, `AVAILITY_CLIENT_SECRET`, `CLEARINGHOUSE_VENDOR`.
Test-only (never set in production): `*_TEST`, `STAGING_TEST_PASSWORD`.
Build-time public values (build args): `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_PROJECT_ID`, `VITE_APP_ENV`, `VITE_APP_TRACKING_ON_APP`.
Runtime: `PORT`, `HOST`, `NODE_ENV`.
Secrets go only through `fly secrets set`, never in `fly.toml` or the repo.

## 7. Manual deploys
- Fly has no GitHub integration unless you add one. Do not run `fly launch --generate-github-workflow` and add no deploy workflow, so pushes to main never deploy.
- From the laptop: `git pull`, review, then `fly deploy --build-arg VITE_SUPABASE_URL=... --build-arg ...` (`--remote-only` builds on Fly; local Docker is not needed).
- Add `docs/FLY_DEPLOY.md` with these steps, rollback (`fly releases`, `fly deploy --image <previous>`), and DNS/cert (`fly certs add revcontrolai.com`).
- Domain cutover: revcontrolai.com currently points at Lovable. Move DNS only after the Fly checks pass. Also update the auth Site URL and redirect URLs in the new project.

## 8. Not touched
Audit math, RLS, report numbers, migrations and the database. No secrets are committed.

## Files changed
- New: `Dockerfile`, `.dockerignore`, `fly.toml`, `docs/FLY_DEPLOY.md`
- Edit, only if approved: `src/lib/turnstile.server.ts` + test (fail closed)
- Edit, only if needed: `vite.config.ts` (preset fallback)
- Update: `AGENTS.md` (one rule: production builds use node-server outside the sandbox), `docs/PORTABILITY.md` (link)

## Risks
- Turnstile currently fails open (section 5).
- Managed email will not work on Fly; Paubox or ZeptoMail must be set before go-live.
- Sign-in sessions and rate limits live in the database, so two machines are safe. Any in-memory cache (the 5-minute CAPTCHA probe) is per machine, which is harmless.
- The `lovable-tanstack-config` behaviour outside the sandbox is read from its current code. A package update could change the default, so pin the version and do the step 1 check on every upgrade.
- The new-style `sb_secret_` key in about 25 direct server clients is not yet live-tested.
