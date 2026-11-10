# Approved QA follow-ups — 9 November 2026

## Result and limits

Preview code only. No publication, live database writes, reload, AI request, activation, switch changes, engine SQL/math, existing RLS or golden fixture changes. Real uploads read OFF before work. Database-dependent completion is blocked; do not treat the proposed SQL or UI guard as deployed server protection.

## 1. Errors and session theory

- Shared API preserves SQLSTATE/PGRST or approved application code on the thrown error and reports stage separately. Existing server_errors schema is reused: `fn/stage`, `code`, source and server-derived org only. No error message, argument, note or provider body is reported.
- Enterprise invalid JSON/schema ->400, returned database failures ->503 with fixed code/query stage, unexpected throws ->500/INTERNAL_ERROR/server. Existing authentication/authorization refusals remain401/403.
- Explicit401/expired-JWT refusals show **Please sign in again**, without logging server errors.42501 remains distinct: it may mean tenant denial or step-up, not necessarily expiry.
- Query found **six**, not seven, same-org errors08:41:18.146–18.826UTC (branding2, onboarding2, recovery2). Auth-log query08:36–08:46 returned no retained rows; user-linked security events08:31–08:51 returned none. Same-page/session theory plausible but NOT proven; retained rows lack user/session/request identifiers. No user ID inferred from org.

## 2. LEIE/OIG

- Acquisition, body-read and parse throws now become fixed stage codes; staging/progress/activation/part codes preserved. Unknown provider text is never saved.
- Cleanup targets exact owned part tags (no LIKE wildcards or broad staging delete); removed the late unscoped ref_datasets update. Failed run stays reserved through cleanup, then existing ref_reload_fail closes it.
- SQL still broadly deletes staging during activation; proposed replacement locks/validates active owned run and deletes only its staging. **UNAPPLIED**. Full stale-lease/replay/racing-worker acceptance not certified.
- Disposable runner attempted and refused because Docker absent. No hosted fallback. Current list was not changed.
- Proposed one manual retry, NOT authorized/executed: after backup/SQL go, disposable incomplete-list/ownership/atomic-success tests pass and approved code is deployed, an admin authorizes ONE refresh through existing MFA control; minute worker stages one part/tick. Accept only completed run with complete source total, saved progress, new version/count and old-list-preserving failure proof. No automatic repeated retry; stop on any code failure. Must be verified before3December07:00UTC.

## 3. Models and summary promotion

- Chart execution/start/worker preflight read active chart prompt.model; summary execution and Admin Test connection read active narrative prompt.model. No direct-model fallback; missing active row means no call/template summary. Regression tool also uses selected prompt.model.
- No prompt activated/deactivated. Existing saved chart4-5 and summary5-5 remain as selected by active metadata; no provider request verifies availability.
- Activation log3796/3798: **Fiza account**,9November08:58:27.070625/08:58:27.644683UTC. Not Aliza's account; cannot identify the physical person clicking.
- New candidates are inactive; UI prevents summary promotion without a trusted working-key test. Server trigger/table proposal is UNAPPLIED. Trusted summary evaluator/persistence remains unbuilt; cannot certify promotion readiness from a ping or mock.

## 4. Retirement configuration

- Admin prompt page warns about active models absent from explicit retirement settings. No date invented for5-5.
- Proposed SQL explicitly stores4-5=2026-11-30 and gateway5=2027-06-30, preserves other dates, reports used models with NULL dates and adds missing-date alert branch. No setting saved yet; fallback dates in existing SQL remain.

## 5. Seroval

- Exact override1.6.11, Bun lock regenerated; installed version confirmed1.6.11. Tested Date/Map/RegExp/typed-array roundtrip and crafted own-constructor no-execution case. SSR preview compilation OK. Full external security rescan/published SSR not run.

## 6. Lint and separate formatting

- Requested ignores .oj-cache/** and src/routeTree.gen.ts saved; lint measured58.267s before and31.992s after formatting, both below120s but **FAIL**.
- One Prettier pass over544 captured source inputs;501 final changed files verified exactly equal Prettier(pre-pass bytes). Managed integration/skill files restored, migrations/CSS untouched. Subsequent logic/test adjustments are separate. Two source-string tests adapted only to whitespace wrapping; assertions retained.
  -155 semantic errors:127no-explicit-any,7control-regex,1unsafe-finally,10irregular-whitespace,5useless-escape,3unused-expressions,1prefer-const,1hooks. Initial152 increased by3test/mock type warnings. No semantic lint fixes.
- High review priority12: unsafe-finally1(MFA return could suppress error), rules-of-hooks1(admin product component), unused-expressions3, control-regex7(review security/parser intent; many legitimate patterns). Type review127any. Lower maintenance16whitespace/escapes/const. Full locations: docs/QA_LINT_RISK_INVENTORY_2026-11-09.md.
- Full lint also reports8784format-rule violations, largely restored managed/generated/skill sources and mismatch between existing ESLint Prettier defaults and .prettierrc.54warnings. Did not disable rules, format managed files or fix unapproved semantics. Formatting list: docs/QA_FORMATTING_FILES_2026-11-09.md.

## 7. Flaky scrubber fixture

- Move Python synthetic generation into beforeAll with bounded30s setup; parser/oracle assertions retain default5s deadline. No skipped assertion or increased score/parser timeout. Isolated3tests passed in2.98s; assertion480ms. Full suite passes.

## Tests

- Final local Vitest643passed/4skipped; Bun6passed; Python6passed; bridge Node6passed = **661passed/4skipped/0failed**. Five golden database cases excluded, disposable RLS/OIG SQL and staging/key tests NOT RUN.
- Synthetic keyboard A/E/R reason/N:9/9width-theme combinations passed with saved UI readback, no page errors/overflow. Authentic persistence/permissions unverified. Preview compilation OK.
- Focused errors/OIG17passed, model/preflight/queue40passed, serialization/model3passed; final API2passed (included in suite).
- Full lint FAIL under32seconds; no false green claim.

## Files and SQL

- Logic/config: src/lib/{api,call-errors,ai-connection}.ts; src/routes/api/public/rpc-error.ts; src/backend/fns/{enterprise,refresh-reference,chart-review,run-audit,admin-control}.server.ts; src/backend/fns/_shared/ai-models.ts; src/pages/admin/Prompts.tsx; tools/ai_regression.ts; package.json,bun.lock,eslint.config.js,.prettierignore; AGENTS.md,roadmap.md,docs/PROJECT_RECORD.md.
- New tests: qa-error-codes,enterprise-errors,leie-cleanup,active-prompt,seroval-regression,api-errors. Existing tests: claim-scrubber-fixture,ai-connection,admin-ai-connection,tier2-ai-preflight,tier2-model-compare-fixture,tier2-review-queue,member-inactive-sessions.
- Full exact **unapplied** SQL: docs/QA_FOLLOWUP_PROPOSED.sql. Objects: new summary_prompt_tests/grants/admin-only RLS; qa_promotion_guard; ai_model_retirements; admin_alerts_for_job added branch; leie_activate; one engine_settings date row and hash-chained audit entry. No applied migration number or mirror created before approval.
- Backup required before application: export schema/data/accounts to your private encrypted backup location; retain current function definitions and existing retirement settings; restore via approved full-backup restore (later writes lost, service interruption) or separately reviewed function/config reversal if no data restoration needed. No backup taken or location claimed by assistant.
- No new secrets needed for these code fixes. Working key, isolated staging, Docker/GitHub checks and fresh backup/SQL go are blockers. Existing OFF switches retained.
