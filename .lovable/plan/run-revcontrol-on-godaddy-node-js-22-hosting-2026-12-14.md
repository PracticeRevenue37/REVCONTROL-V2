# Run RevControl on GoDaddy Node.js 22 hosting

## What I found (read-only)

- `package.json` is already at the repository root. It has no `start` script and no `engines` field.
- The production server is not Vite preview. The build produces a self-contained Node server at `.output/server/index.mjs` when the build target is `node-server`. This is the same path the existing `Dockerfile` and `fly.toml` use.
- Without that target, a build outside Lovable produces a Cloudflare bundle that `node` cannot start. This is the real cause of a failing `npm start` on GoDaddy.
- Inside Lovable the build tool ignores `NITRO_PRESET` (warning only), so setting it in the script does not change Lovable preview or publishing.
- `vite`, `nitro`, `@lovable.dev/vite-tanstack-config` and `@vitejs/plugin-react` are needed by `npm run build` but sit in `devDependencies`. A host that installs production dependencies only cannot build.
- There is no `package-lock.json`; the project uses `bun.lock`.

## Changes

### package.json

```text
"scripts": {
  "build": "NITRO_PRESET=${NITRO_PRESET:-node-server} vite build",   (was "vite build")
  "start": "HOST=${HOST:-0.0.0.0} PORT=${PORT:-3000} node .output/server/index.mjs",   (new)
  ...all other scripts unchanged
},
"engines": { "node": ">=22" }   (new)
```

Moved from `devDependencies` to `dependencies`, same versions, using the package manager so `bun.lock` stays in sync:

- `vite` 8.3.8
- `nitro` 3.0.260603-beta
- `@lovable.dev/vite-tanstack-config` 2.28.0
- `@vitejs/plugin-react` ^5.2.0

Everything else (lint, tests, types, drizzle-kit) stays in `devDependencies`. No package is added, removed or upgraded.

### vite.config.ts and other config

No change planned. Reasons:

- The Node server binds to `HOST` and `PORT` itself; `allowedHosts` applies only to Vite dev/preview, which production does not use.
- A fixed target in `vite.config.ts` would risk Lovable publishing.
- `Dockerfile`, `fly.toml`, routes, server code and environment variable names stay as they are.

### Docs

- `docs/PORTABILITY.md`: short "GoDaddy Node.js 22" section (build command, start command, variables to set).
- `AGENTS.md`: one rule that `build` defaults to the Node target outside Lovable and `start` runs `.output/server/index.mjs`.

## Verification (in this order)

1. Lovable build still produces its normal output (build log entry "build OK", preview loads).
2. In a clean copy under `/tmp`, on Node 22: `npm install --omit=dev`, `npm run build`, `npm start`.
3. With `PORT` unset, the server answers on `0.0.0.0:3000`; with `PORT=4567`, on that port. Check `/`, `/login` and `/api/public/live`.
4. Full offline test suite and the production build, with counts reported.

If step 1 or 2 fails:

- Lovable build affected: revert `build` to `vite build` and add a separate `build:node` script; GoDaddy then uses that as its build command.
- `npm install` fails on peer dependency resolution: add a one-line `.npmrc` (`legacy-peer-deps=true`) and re-test.
- Node server fails to start: stop and report the error before changing any server code.

## What you set on GoDaddy

- Build command `npm run build`, start command `npm start`, Node 22.
- Build-time public values: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_PROJECT_ID`, `VITE_APP_ENV`, `VITE_APP_BASE_URL` (already in `.env.production` if the repo's env files are deployed).
- Runtime secrets, same names as in Lovable: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `PHI_KEY`, `PHI_KEY_ID`, `PHI_SALT`, `SIGNUP_IP_SALT`, `ANTHROPIC_API_KEY`, `APP_BASE_URL`, `APP_ENV`, `EMAIL_PROVIDER`, `MS_TENANT_ID`, `MS_CLIENT_ID`, `MS_CLIENT_SECRET`, `MS_SENDER_ADDRESS`, `SEND_EMAIL_HOOK_SECRET`, `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`.
- After the address changes: `cron_config.base_url`, the Supabase auth email hook URL and `VITE_APP_BASE_URL` must point to the new address (separate, approved steps).

## Not included

- No SQL, migrations, secrets, publishing or homepage changes.
- No `package-lock.json` (a second lockfile could confuse Lovable's installs); GoDaddy's `npm install` resolves versions fresh from the ranges.
- No new test file; the check is the real install, build and start run above.

## Risks

- GoDaddy's install resolves without a lockfile, so caret-ranged packages may differ slightly from Lovable's.
- This app handles PHI: GoDaddy hosting needs a signed BAA before any real patient data is served from it.
- If GoDaddy's build step has less memory than the build needs, the build can be killed; the fallback is to build elsewhere and deploy `.output/`.
