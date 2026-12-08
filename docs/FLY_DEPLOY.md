# Manual production deployment on Fly.io

Production app: `revcontrol`, region `iad`, Node 22. Lovable preview remains unchanged.
This is the clean-start backend, not a copy of Cloud users, practices, claims, reports or files.
No command below should be run against Lovable Cloud. No migration or database changes are part of this delivery.

## Before deploying

- Confirm the Fly.io account/hosting arrangement has the required BAA and security controls before any PHI is used. A database BAA alone is not sufficient.
- Use the existing clean-start project and verify its bootstrap, reference data, auth, storage policies and grants locally. Keep uploads and cron disabled until synthetic acceptance passes.
- Install `flyctl` on your laptop and run `fly auth login`. If the app does not exist, run `fly apps create revcontrol` in the correct organization. The name must be available and owned by your organization.
- Check out the approved commit locally. Do not connect Fly to GitHub or create a Fly deployment workflow. No existing Fly workflow was found during this change. Lovable edits/pushes do not deploy Fly; only your manual `fly deploy` does.
- The existing `@lovable.dev/vite-tanstack-config` dependency is already pinned exactly to `2.28.0`; no dependency update was needed. Nitro is pinned to `3.0.260603-beta`. Docker pins Bun to `1.4.5` and uses Node 22.

## Configuration: laptop only

`fly.toml` contains only public runtime configuration, including `APP_ENV="production"`.
Put server credentials into Fly secrets, not the Dockerfile, build arguments, repository, chat or screenshots.
For example, create a protected, git-ignored `.env.fly.local` locally and import it:

```powershell
Get-Content .env.fly.local | fly secrets import --app revcontrol
```

Restrict access to the local file, do not print it, and delete it securely after import. It is excluded by `.dockerignore` (`.env.*`). Do not supply that file or its values to Lovable.

Configure `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `APP_BASE_URL`, `SIGNUP_IP_SALT`, `PHI_KEY`, `PHI_SALT`, `TURNSTILE_SECRET_KEY` and `TURNSTILE_SITE_KEY`; set other feature secrets according to `docs/PORTABILITY.md`. Preserve encryption keys for any data encrypted in the new project. Select a standalone email provider (`EMAIL_PROVIDER=paubox` or `zeptomail`) with its corresponding API key rather than assuming the managed default is portable. Direct CRM needs `ZOHO_MODE=direct` and its OAuth settings if CRM is used. Disable app-page tracking with `TRACKING_ON_APP=false` if required.

Turnstile precheck on Lovable Cloud: both `TURNSTILE_SECRET_KEY` and `TURNSTILE_SITE_KEY` are configured; `APP_ENV` is unset (not registered as a Cloud secret and absent in the sandbox environment). No settings were changed. Missing-key refusal applies **only** when server `APP_ENV` is exactly `production`; unset, staging and development keep their existing behavior. Dev/recognized preview hosts retain test-key verification. In production, missing either key rejects signup preflight and login/sign-in-link/reset, including before the auth CAPTCHA probe. The existing caller error status/messages remain unchanged. This does not bypass independently enabled auth-service CAPTCHA.

## Build and deploy manually

Set these **public** variables in your laptop's PowerShell session. Use your new project's public URL/key, never a privileged key. Public `VITE_*` values are compiled into the browser bundle; changing runtime secrets does not change them.

```powershell
fly deploy --app revcontrol --remote-only `
  --build-arg "VITE_SUPABASE_URL=$env:VITE_SUPABASE_URL" `
  --build-arg "VITE_SUPABASE_PUBLISHABLE_KEY=$env:VITE_SUPABASE_PUBLISHABLE_KEY" `
  --build-arg "VITE_SUPABASE_PROJECT_ID=$env:VITE_SUPABASE_PROJECT_ID" `
  --build-arg "VITE_APP_ENV=production" `
  --build-arg "VITE_APP_TRACKING_ON_APP=false"
fly scale count 2 --app revcontrol --region iad
fly status --app revcontrol
fly checks list --app revcontrol
```

`min_machines_running=2` is not an initial provisioning command; explicitly scale and confirm two running machines in `iad`. Auto-stop is `off`, so machines do not scale to zero. Start with 1 GB RAM per machine and measure peak PDF/ZIP memory before production workloads.

The Docker build runs `NITRO_PRESET=node-server bun run build`, then the non-root runtime runs `node .output/server/index.mjs` on `0.0.0.0:8080`. No explicit Nitro preset is added to `vite.config.ts`, preserving Lovable's sandbox selection. The installed config honors external Nitro selection outside the sandbox. Docker excludes all `.env` files and copies only `.output` into the final image. No runtime credentials are available at build time.

Fly checks `/api/public/live`: HTTP 200, `{"ok":true}`, no dependency on database, email or CRM. The existing `/api/public/health` remains the detailed monitoring endpoint. **Liveness is not readiness**: a green Fly check does not prove database access, encryption, email, sign-in or audit processing works.

## Image verification and acceptance

Docker is not installed in the Lovable sandbox, so the image was not built or run there. Build on Fly or a laptop with Docker. Inspect build output to confirm the Node preset and `.output/server/index.mjs`, not a Worker deployment artifact. If Node selection fails, stop before cutover; do not change the Lovable sandbox preset.

Before moving DNS, verify on the running Node image with synthetic data:

1. Signed-out `GET /api/public/live` returns exactly HTTP 200 and `{"ok":true}` even while dependencies are unavailable; `/api/public/health` still reports them accurately.
2. Server-rendered pages load and security headers/nonced scripts work. Sign-up, login, reset, invite and MFA work with your production Turnstile widget/domain and configured auth Site URL/redirects.
3. Missing Turnstile keys refuse signup/login when `APP_ENV=production` on an isolated test deployment only. Never delete current Cloud secrets to test this.
4. Synthetic uploads, one queued audit, published report, authorized PDF download and masked drill-down read back correctly, without exposing PHI in logs.
5. Email reaches an approved test inbox, and direct CRM only receives the existing PHI-free payloads if enabled.
6. Restart/rolling-deploy interruption recovers through the existing persisted queues. `EdgeRuntime.waitUntil` fallbacks await work on Node; outbound `AbortSignal` timeouts remain unchanged, but internal `localFetch` dispatch does not automatically cancel a handler at timeout. Check actual queue tick duration against cron's 60-second HTTP timeout.

PDFs use bundled font data, pdf-lib/fontkit and in-memory rendering, not disk access. Node 22 supplies Web Crypto, fetch and AbortSignal APIs; compatibility still needs the above image-level acceptance. Uploads go directly to storage, but parsing downloads/decompresses them into server memory; existing bounded validation must remain intact. No universal new request-size limit is introduced here; the assistant's per-image 4 MB cap is not an overall JSON-body cap.

After acceptance, configure the new project's cron base URL/enable switch **locally under separate approval**, update auth URLs/Turnstile allowed hosts and certificate/DNS configuration. Those are not changed by this commit. Run `fly certs add revcontrolai.com --app revcontrol` if needed, and move DNS only after acceptance. Do not remove Cloud.

## Raw-fetch privileged Bearer headers: compatibility inventory

`sb_secret_` credentials are opaque API keys, not JWTs. No header fixes were requested or applied. The following server source locations place `SUPABASE_SERVICE_ROLE_KEY` (or an alias of it) in a Bearer header **outside supabase-js**:

| Source location at review | Destination / actual transport |
| --- | --- |
| `src/backend/fns/start-audit.server.ts:186` | `run-audit`; `localFetch` routes `/functions/v1/*` in-process |
| `src/backend/fns/run-audit.server.ts:512` | `callFunction` helper; function dispatch in-process via `localFetch` |
| `src/backend/fns/daily-jobs.server.ts:26` | `call` helper; function dispatch in-process via `localFetch` |
| `src/backend/fns/manage-users.server.ts:169` | `send-email`; function dispatch in-process via `localFetch` |
| `src/backend/fns/audit-action.server.ts:96` | `callRunAudit` helper; function dispatch in-process via `localFetch` |
| `src/backend/fns/admin-control.server.ts:326,347` | Actual HTTPS fetch to this app's `/api/public/cron/daily-sam` and `/api/public/cron/monthly-leie` |

The first five do **not** send the service key to the database's Auth/PostgREST gateway: `_shared/runtime.server.ts` intercepts them and calls `runFunction`. The two admin HTTP calls are verified by this app's own cron handler, not a JWT gateway. Keep these distinctions when testing new-style credentials; do not blindly remove internal authentication.

Additional Bearer headers constructed for direct `runFunction(new Request(...))` calls, **not raw fetch**:
- `src/routes/api/public/cron/$job.ts:122,154`.
- `src/backend/fns/admin-control.server.ts:269,372`.

Legacy deployment-source counterparts (excluded from the Fly image and not deployed by this plan) make actual raw HTTP function calls: `supabase-source/functions/start-audit/index.ts:147`, `run-audit/index.ts:495`, `daily-jobs/index.ts:19`, `manage-users/index.ts:91`, `audit-action/index.ts:86`. Those would need gateway/key compatibility review if deployed separately with `sb_secret_` keys. Do not deploy them for this Node app.

All supabase-js clients and real Auth/REST/storage requests still need a synthetic Node acceptance run with the new project's key types. This inventory is not that verification.

## Rollback and manual-only operations

Record the approved commit and image reference before every deploy. Use `fly releases --app revcontrol` and `fly image show --app revcontrol` to record the current release/image; redeploy a previously recorded image with `fly deploy --app revcontrol --image <previous-image-reference>`. An image rollback does not roll back database changes (none are included here).

No deployment, secrets update, certificate/DNS change, cron change or database operation was executed during implementation. No audit math, RLS, migrations or report numbers were changed.