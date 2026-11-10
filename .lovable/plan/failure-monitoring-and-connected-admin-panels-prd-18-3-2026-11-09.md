# Failure monitoring and connected Admin panels — PRD 18.3

## Existing foundation and gaps

- Existing browser-to-server Sentry relay keeps `SENTRY_DSN` server-only, skips missing configuration, and tags environment/release. Strengthen privacy: current regex scrubbing cannot reliably remove arbitrary names from error messages or stacks.
- `security_events`, admin-only access, structured request/job logging, all four login panels, health helpers, and six requested alert types already exist. Reuse them; do not create duplicate tables, panels or monitoring stacks.
- Current alert delivery is effectively once per day despite an hourly claim function. Email alert logic currently ignores samples below five messages. Suspicious-login aggregation uses clock-hour buckets rather than a rolling hour. `/api/health` is tied to the OFF status-page switch; `/api/public/health` is the existing monitor-accessible path.
- Read-only check confirms real uploads remain OFF. No settings changed.

## What to build

1. **PHI-safe error tracking:** retain browser relay and server-secret DSN. Construct an allowlisted payload before the browser sends anything and again before Sentry receives it: fixed error category/code, validated environment/release and correlation ID, safe static source locations only. Drop arbitrary messages, dynamic URL segments, names, emails, phone/account identifiers, bodies, file contents, headers, cookies, breadcrumbs and user data. Do not rely on regex to recognize names. Missing DSN quietly disables delivery; no session replay or added analytics. Preserve safe diagnostic location information and existing error-page behavior.
2. **Structured logs:** reuse request middleware and job logging. Fill uncovered job paths; one canonical JSON outcome per request/job with generated request ID, verified role when available (otherwise unknown), allowlisted function, duration and fixed result code. Never log raw exceptions or request data. Do not weaken authentication or trust logging claims for authorization.
3. **Four login panels:** reuse `security_events` and current Control Center panels. Verify exactly one durable event for actual sign-in success/failure, reset request/completion where the flow supports it, successful MFA add/remove and lock transitions. Preserve all existing lockout/wait/MFA rules and existing RLS. Keep raw identities out; use existing keyed hashes for rolling-hour counts. Connect failed logins, suspicious alerts, current locked accounts and selectable-day login activity to bounded authenticated aggregates. Show unavailable on errors, not fabricated zeros. Do not backfill invented history.
4. **Health:** use one shared database/storage/AI/email/queue result for Admin and external monitoring. Make `/api/health` the requested safe aggregate endpoint, with `/api/public/health` remaining the monitor-accessible canonical path where published authentication blocks `/api/health`. Do not enable `status_page` or expose incident text. Validate published access before promising the short path works without login. Return no secrets, identities, raw errors or stored content. Clearly distinguish configured/no recent evidence from verified AI/provider success; do not make paid AI calls on every monitor request. Use a recent authorized synthetic connection result where available. Missing required configuration must not misleadingly look healthy.
5. **Admin alerts:** reuse existing atomic claim and email outbox; enforce one alert per type per rolling hour across all workers and email/Slack combined. For the six requested types: terminal failed audit runs (not every transient engine failure), queue wait strictly over 15 minutes, delivered-email ratio strictly below 90% over 24 hours (no unrequested five-message exemption), at least 10 failed logins on one account within a rolling hour, overdue references using existing due rules, and actual AI service errors. Preserve unrelated alert types, upload batching/caps, Tier 2 backoff/one-alert behavior and sender configuration. Messages contain counts, fixed descriptions and admin links only; never identifiers or dollars.
6. **Delivery reliability:** queue email idempotently, check enqueue/delivery errors, record fixed outcomes, and treat Slack missing as disabled. Use `SLACK_WEBHOOK_URL` only on the server, enforce staging notification isolation, and never silently mark rejected Slack requests delivered. Persist claim/outbox progress so retries cannot duplicate successful channels.
7. **Default-OFF rollout:** register an `observability_hardening` Product switch using existing controls; preserve existing behavior while OFF. Keep all new switches OFF, including queue reliability; do not publish. Reuse existing hourly checks and event-driven failure hooks rather than adding another polling job. Respect existing Admin authorization, fresh two-step confirmation and hash-chain logging for test actions.

## Tables, pages and files

- Existing tables: `security_events`, `security_login_state`, `ops_alert_state`, `email_outbox`, `server_errors`, `audit_log`; existing queue/run and reference tables are read-only inputs.
- If needed, one additive numbered migration for aggregate/claim helpers or durable delivery fields; no recreation of `security_events`, no changes to existing RLS, audit engines or scoring math. New helper access is denied by default and covered in the isolation matrix.
- Pages: existing Admin Control Center and Security view only; no new layout, theme, global CSS, shared UI, color/font/spacing changes.
- Candidate files: `src/lib/observability/{scrub,browser}.ts`, existing `observability.server.ts`, `alerts.server.ts`, `health.server.ts`, verified auth/MFA event hooks only, `src/start.ts`, server error entry if required, existing browser-error/health/cron routes, Admin data service/types, Product switch catalog, related tests and project records.

## Approval and dependencies

1. Wait for **go** on this plan before implementation.
2. Before database changes: request backup → wait for **backup done** → show complete proposed SQL/touched objects → wait for separate **go**. The earlier queue plan remains paused at its own backup gate; do not apply it as part of this task.
3. Check existing Sentry/Slack service access and secret-name availability without exposing values. No secret changes or test sends during planning. Use secure forms only if setup is authorized and required; never request keys/webhook URLs in chat.
4. Isolated staging app/database settings are absent in this sandbox; forced external errors, real-panel acceptance and alert-delivery tests need that target, synthetic authorized users, Sentry inspection access, and staging-only activation approval. Never substitute the shared Summit backend. Missing sandbox secret variables do not establish hosted configuration.

## Verification and done criteria

- Full suite with pass/fail/skipped/blocked totals; add tests for PHI-like arbitrary names/messages/stacks, missing DSN, environment/release, fixed log fields and all verified security-event transitions.
- Concrete alert boundary tests: 15 minutes vs over 15; 90% vs below 90%; 9 vs 10 failures in rolling 60 minutes; two concurrent claims; 59:59 vs 60 minutes; channel failure and duplicate delivery. Preserve unrelated rules.
- Isolated SQL matrix: admins read, every other role denied; spoofed event writes rejected; existing policies unchanged.
- Staging: trigger browser and server synthetic errors, inspect actual Sentry events and confirm no synthetic identity/body/file sentinel survived; do not count mocks or HTTP acceptance alone as Sentry visibility.
- Staging: persist synthetic login/security events through real authorized flows; all four panels read the same expected real counts back. Test each of the six alerts through the actual evaluator/outbox, verify email and optional Slack receipt plus throttling. Cleanup test fixtures safely without deleting audit evidence.
- Verify public uptime access and Admin health agreement; test degraded/down/missing-configuration states without altering production services.
- Inspect existing Admin at 390/1024/1440 in all themes; whole diff must leave protected styling, engine SQL/math, existing RLS and golden fixture untouched.
- Report every changed file/migration and unresolved acceptance blocker. No implementation, service connection, database mutation, tests, switch activation or publication has occurred during this planning review.
