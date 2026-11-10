# Launch staging setup — 10 November 2026

Use the existing workflows; no infrastructure is provisioned by this checklist. Only synthetic data is permitted. No feature switch, database setting, migration or publication is changed here.

## Operator steps

1. Connect the repository to GitHub. Create protected `staging` environment approval and required **Post pass/fail summary** plus security check branch protection; disallow bypass. Do not grant staging secrets to fork PRs.
2. Provision a separate app deployment and separate database/storage/auth target; record reference privately and verify it is not REVLENS live. If setup fails, stop database work entirely—no queries/migrations/seeds/tests against live as fallback.
3. Pair the app's public backend configuration and server secrets to that same staging target. Set both environment modes to staging through authorized configuration. Use new independent encryption, session, cron, CAPTCHA and email secrets; do not copy production secrets. Staging banner visible, ad/CRM traffic off and email allowlisted.
4. Inventory the ordered applied migration mirrors. Rehearse only approved migrations in disposable local CI, then review exact staging deployment SQL/dry-run/backup/approval. Review-only `docs/*PROPOSED.sql` are not part of applied migrations. Do not alter existing RLS/engine SQL to make tests pass.
5. Configure private storage/auth redirects/verification sender in the authorized service. Deliver actual signup verification mail to the private test inbox; never auto-confirm or fabricate links. Staff enroll/verify authenticators normally.
6. Provision the independently guarded cleanup adapter and per-run synthetic QA fixtures described in `CI_ACCEPTANCE.md`. Do not use blanket seed/reset on shared organizations or Summit.
7. Set GitHub secret **names only**: `STAGING_APP_URL`, `STAGING_SUPABASE_URL`, `STAGING_SERVICE_ROLE_KEY` and authorized synthetic `ANTHROPIC_API_KEY`. Supply private inbox/cleanup paths through existing variables. Secrets stay in vaults, never commits/chat. No new credentials requested in this task.
8. Deploy the exact PR revision to staging. Keep feature switches OFF; test gate-ON paths only under a separately approved isolated setup. Confirm production is never targeted.
9. Run the existing frozen-install, typecheck, configured lint/unit, dependency scan and disposable DB jobs. Docker is provided by GitHub hosted Linux runners. The golden DB must truly return `2026-09-15` before writes; merely setting JavaScript time/TZ is insufficient. Fixed-clock provisioning remains unresolved, so a clock refusal is BLOCKED, not a golden pass.
10. Run the five golden DB cases, per-role matrix and known-leak/dollar mutation negative controls; retain artifacts. Run authentic signup validation/verification/sign-in lockout/upload→audit→report/PDF/Unlock/QA/Guide and payment-evidence recovery acceptance. Missing inbox/cleanup/fixtures/provider results fails acceptance.
11. Stage an inactive candidate and matching PR fixture for direct-AI regression. E/M≥90%, procedures≥95% without rounding; missing/stale/malformed evidence fails. No activation by the runner. Real calls incur cost and require separate authorization.
12. Review artifacts and scoped cleanup readback; document all skipped/blocked jobs. Publish nothing. Any later production change needs fresh backup, complete SQL/rollback and explicit SQL go; app publication is Fiza's separate decision.

## Docker reminder

Docker/local stack is required for complete migration replay/rollback, RLS/storage/RPC role isolation, deliberate leak negative control, five database golden cases/clock, audiology database assertions, financial preservation/LEIE/promotion/retention SQL and lossless recovery merge rehearsal. Local unit/parser/scorer and synthetic intercepted browser checks do not require Docker but cannot replace these results. Authentic staging Playwright/provider checks require the isolated deployed services, verification inbox, sessions/fixtures/cleanup and approved AI account, not simply Docker.
