# Security testing report

## 2026-11-02 — Upload findings

- Final results: 405/405 Vitest and 6/6 Bun passed; 5 database golden cases skipped. Latest automatic build OK. Publish requested; deployment completion not confirmed. Published health returned 200 comingSoon (not evidence of the new upload deployment).
- Read-only Test Summit inspection: Realistic_demo_BlueRidge_Dermatology.zip failed content inspection BEFORE extraction; zero child rows. Every member was therefore not extracted/imported. No stored-member inventory survives and the actual archive was not attached here, so exact internal filenames cannot be certified. Separately uploaded remittance_835.txt parsed; no separately registered 837P file appears. The five problematic CSV header arrays were inspected without row data.
- Expanded shared parser aliases for snake_case/spaces and common PM exports; charge lines lacking line numbers receive sequential numbers within each claim/date; denials can match claim+CPT. Long-form aging is translated to existing canonical buckets; full-name rosters accepted. Existing audit engine SQL and dollar logic untouched.
- ZIP reader bounds advertised and actual output to 50 MiB and 100 entries, checks paths, ignores metadata/unsupported formats with outcomes, validates each child by contents and shows ZIP children in the file list. Original ZIP is NOT reparsed automatically and no existing practice data was mutated.
- Duplicate-looking names normalize browser `(1)` copies; Cancel/Keep both/Replace dialog. Replace imports first and removes prior file via existing audited/step-up delete only after successful parsing without reported row/provider warnings; whole-ZIP replacement refuses. This is a name heuristic, not content-hash deduplication; concurrent uploads/renamed copies can bypass the warning. Keep both preserves file entries but canonical business-key upsert behavior remains unchanged. Replacement is not an atomic database rollback and may update canonical rows before a later warning/error.
- Server compares billing/group NPI and provider NPI/name against the file's own organization; generic mismatch warning is stored without patient data. Warning does not reject or prove foreign ownership; incomplete provider setup can trigger it.
- Tests: 13 new cases (five supplied report layouts, PM aliases, mapping fallback, aging boundaries, duplicate names, NPI warnings, TXT EDI in ZIP, archive safety, aligned size limit); full Vitest suite and Bun parser/frontend-key checks rerun. Five live-DB golden cases skipped without disposable database. Initial commands included Bun-only tests in Vitest, corrected to proper runners.
- Synthetic browser: existing shell + upload form, recognized-header/practice warning, ZIP TXT child, duplicate Keep both, 390/1024/1440 no horizontal overflow; zero page errors on final run. All HTTP data synthetic/intercepted; this does not prove genuine signed-in upload→database ingestion, Replace deletion, or full WCAG certification.
- Files: src/backend/fns/parse-file.server.ts; src/lib/{upload-archive,upload-checks,api,constants}.ts; src/components/upload/{UploadCenter,Dropzone}.tsx; src/types.ts; tests/upload-findings.test.ts; AGENTS.md; roadmap.md; this report. Existing upload metadata/private storage/RLS/session gates reused. No migration, SQL, new secret, setting, audit engine or reference-data changes; no email/Zoho invoked.

## 2026-10-30 15:23 UTC — Approved reset completed

- Native auth API permanently deleted synthetic.owner@example.test, fizarashid995@gmail.com, work@gmail.com and touseefriaz.ny@gmail.com; each returned 200. Exact native keep-set verified: Fiza admin, Touseef company email, Aliza, fizarashid456.
- Deleted five approved organizations and their dependencies, plus Test Summit operational inputs/results/demo/monthly/recovery/scrubber/contract/support/invite data. Final live counts: 4 accounts/profiles, 5 organizations, 0 audit runs/reports/file records/audit_job_runs/engine attempts/active queue messages. Removed 24 archived messages after inspection; verification follows.
- Native Storage API deleted 33 operational objects. Retained Test Summit signed BAA PDF, independently checked present. Eight reference bucket objects untouched.
- Authorized fee preservation: moved 15 non-Test Summit fee schedules and their payer to Internal team, kept other 15 on Test Summit. All 30 rate rows' hash excluding org/source-file references matched 42c3ec7a78a5fe2ff1f21f50bd54c61e before/after. Source-file links cleared by existing FK on file deletion.
- PASS before/after hashes: settings, flags, prompts, fix templates, all four Summit providers and signed BAA database record identical. All 924 prior audit log rows remain; exactly one 'System reset at Fiza\'s request' entry appended. SAM 133901/LEIE 80544 retained; no reference mutation executed. Accept real uploads remains false; organization plans/test flags unchanged.
- Worker schedule id 4 restored active and verified; queue quiet, no active worker queries. Cloud auth/database responding normally: memory 64%, disk 27%, connections 17/60, database 222 MB. Published /login and /api/health 200; health returns comingSoon rather than database metrics, so infrastructure health comes from Cloud tools.
- PASS 18/18 existing queue/demo safeguard tests. No new code/business rules, migrations, secrets or deployment. No email or Zoho delivery invoked.
- NOT VERIFIED: four password/CAPTCHA/MFA sign-in journeys. Kept auth credentials intact/no bans; Aliza was already email-unconfirmed and remains so. Known minted-session session_id limitation prevents those checks from proving app sign-in; do not bypass security or auto-confirm.

## 2026-10-30 after 15:16 UTC — Approved reset blocked by reference-data dependency

- Approval keeps four users (Fiza admin, Touseef company address, Aliza, fizarashid456) and five organizations including both system placeholders. No destructive reset actions performed.
- Live inspection: 15 protected fee_schedules rows belong to non-Test Summit slated for deletion; org_id and payer_id foreign keys block removing that organization/payer. Another 15 belong to kept Test Summit. Deleting them violates explicit keep-reference-data instruction; changing their tenant association needs user decision. Do not silently make these rates global.
- Preserved dependencies: audit_log has no foreign keys and its three append-only/hash-chain triggers remain installed; zero engine_settings/prompt_versions references to deleting users.
- Current counts (pre-reset, not final): 8 auth accounts, 10 organizations, 19 audit runs, 17 file records, zero queue messages. Worker remains paused from the previous turn.
- Kept-account metadata: all four have password credentials and no current ban; Aliza email_confirmed_at is null. No password, CAPTCHA or MFA end-to-end sign-in tested and no auth setting/confirmation changed.
- No migrations, reset deletion, emails, Zoho actions, new secrets or deployment. Await choice on preserving the non-Test Summit fee schedules; restore schedule after reset as requested.

## 2026-10-30 15:10 UTC — Emergency demo cancellation and reset inventory

- PASS: disabled audit-worker schedule id 4; listed schedules twice confirming inactive. Other schedules unchanged.
- Cancelled queued/running jobs only for active Test Summit demo manifest c6b88fda-3aed-45f1-9c9a-08ae91daf046; first operation affected 127 dispatch rows/messages and cancelled 3 active database queries. An existing worker wake/missing-queue recovery re-created messages before verification; did not claim first cleanup succeeded.
- Second cleanup marked 113 unfinished demo engine records skipped with DEMO_CANCELLED (there is no cancelled status), marked 113 requeued dispatch rows failed with DEMO_CANCELLED, and removed 122 remaining/stale demo messages. Completed records and input data retained. No engine function or financial value changed.
- PASS final live SQL verification: zero demo queued/running engine records, zero demo queued/running dispatch rows, zero demo queue messages, zero total queue messages, zero total queued/running dispatch rows, zero active worker database queries. This verifies quiet state, not permanent denial of future manually started audits; worker remains paused.
- PASS Cloud auth/database reachability; health snapshot: database/pooler up, memory 67%, disk 28%, 15/60 connections, 1/200 pool clients. Historical restart cause not established.
- Current inventory read: 8 accounts, 10 organizations. Two similarly named Touseef accounts require explicit retention choice; no account, organization, upload, report or other reset data deleted. Await deletion list approval.
- No migrations, application deployment, new secrets, emails or Zoho requests. No full test suite/sign-in journeys run: this turn changed queue data only, with live state checks above. Resume worker after reset only with authorization.

## 2026-10-30 after 14:38 UTC — Live protection blocked by backend outage

- Initial Cloud status: auth-to-database probe timed out; read_query: pooler unavailable. Current db_health metrics unavailable; historical exhaustion flag false does not establish the 14:32 restart cause.
- Recovery restart requested successfully; subsequent status still starting/applying changes. This recovery request is separate from the earlier 14:32 restart. No repeated restart requested.
- Live probe at 14:43:39 UTC: /api/health timed out at 15.002 s; homepage returned 200 in 2.305 s. Signed-in workflows and real-practice job failures unavailable to verify.
- Prepared emergency Test-Summit-only claim gate in /tmp staging, NOT applied: preserves demo job/message rows and selects eligible non-demo queue messages directly, avoiding demo head-of-queue starvation. Installed queue schema/function must be verified when healthy before applying. No application or engine SQL changes.
- PASS: 18/18 existing focused Vitest queue/demo tests across four files. These do not validate an unapplied pause, financial equality, new scheduling, or live recovery.
- NOT RUN: isolation optimization, before/after plans/timings, all-financial-value equality, restored 13.73%/7.63%/45.7 baseline, setup rehearsal, demo resumption. App-callable trusted infrastructure memory telemetry could not be verified; do not claim an automatic >85% stop is implemented.
- No migrations, email/Zoho requests, demo deletion, manual worker wakes, new secrets, or website deployment. Pause and remaining demo readiness UNCONFIRMED while Cloud unavailable.

## 2026-10-30 — Normal demo dispatch and missing-queue recovery

- Applied live Drizzle 0087_audit_missing_queue_recovery.sql (source 0089): 15-minute missing-message detection, bounded advisory-locked recovery through enqueue_audit_run, scheduler integration, in-app admin alerts and demo step-chain stop after scoring. Admin Retry uses the same recovery RPC; no engine body or audit math changed.
- First dispatch transaction failed atomically on audit_runs_one_active_tier1; no partial dispatch committed. Applied live Drizzle 0088_summit_demo_queue_review_state.sql (source 0090): designated active Test demo runs stay qa_pending while worker jobs execute. Ordinary one-active Tier 1 index remains unchanged.
- Normal queue dispatch then succeeded for all 12 manifest months; preparation finished for all 12 and created all 144 engine audit_job_runs. No direct engine execution used. Last readable worker queue: 2 A/R jobs done, 1 denials job running, 141 waiting. Last readable engine status query still showed 144 queued, so these are NOT verified calculation completions or engine timings.
- Published scheduler worker calls returned 200 on preparation. One additional normal worker HTTP request via localhost timed out after 90 seconds; later database pooler reads and auth health probe became unavailable. Current metrics unavailable; historical exhaustion flag false does not establish cause. Stopped manual worker requests; final per-month completion/durations unavailable.
- PASS rollback-only Test Summit SQL: exactly 15 minutes excluded, over 15 minutes detected, normal _prepare enqueued, repeat recovery returns zero, active preparation excluded; every temporary test write undone (tests/sql/audit_missing_queue.sql).
- PASS 19 focused tests, then full correct-runner suite: 388/388 Vitest, 6/6 Bun; 5 DB golden cases skipped without disposable DB. Initial unrestricted Vitest command rejected the 3 Bun-only suites; rerun with correct runners passed. Latest automatic build OK.
- Read-only pre-dispatch scan: no non-Test practice with eligible missing-queue jobs; only Test Summit’s 12 draft months/144 engines. No real-practice rows dispatched by this task. Runtime recovery alerts are in-app/audit log only, not email or Zoho.
- Files: daily-jobs.server.ts, ControlCenter.tsx, AGENTS.md, source migrations 0089–0090, tests/audit-missing-queue.test.ts, tests/sql/audit_missing_queue.sql, roadmap.md and this report. No new secrets or website deployment.
- BLOCKED: final 144 completion, real per-month engine durations, restored baseline 13.73%/7.63%/45.7, and authenticated rollback-only Finish demo setup rehearsal. Button NOT ready. No report publication/payments/removal or demo email/Zoho requested. Scheduler normal queue remains armed; cannot verify later state while database unavailable.
- Intermittent read recovered near 14:29:55 UTC: actual engine statuses 5 done, 139 queued, zero failed/running. January 1 done/11 queued, completed-engine sum 21.403 s; May 4 done/8 queued, completed-engine sum 454.376 s; every other month 0 done/12 queued, no duration yet. These are summed real engine durations, not full-month wall time. Next running/failure diagnostic read again failed with pooler unavailable; do not claim all 144 finished or the outage recovered.

## 2026-10-30 — Demo queue readiness check after 14:10 UTC

- Read-only live check scoped to active Test Summit batch c6b88fda-3aed-45f1-9c9a-08ae91daf046: 12 draft monthly runs (Nov 2025–Oct 2026), 144 engine status rows, all queued; done/skipped/running/failed all zero.
- Every month has the same 12 waiting engines: ar, denials, em_distribution, enrollment, exclusion, hygiene, icd10, modifiers, ncci, specialty, underpayment, workflow. All have zero attempts, no start time and no recorded error.
- Dispatch diagnosis: zero audit_job_runs, zero pgmq queue messages for these runs, zero engine_job_attempts. These are undispatched status rows, not jobs currently being processed. Worker claiming uses audit_job_runs referenced by pgmq messages; waiting alone cannot finish these rows.
- Finish demo setup is NOT ready. Conditional baseline recalculation and rollback setup rehearsal NOT RUN because no engine finished. The earlier baseline pass does not verify the restored batch.
- No database writes, migrations, engine/math changes, queue dispatch, emails, Zoho, new secrets or deployment. Only this report and roadmap updated; no application changes or new tests required for this read-only check.

## 2026-10-30 — Removal attribution and exact-restoration investigation

- Audit log at 11:58:17.217110 UTC records remove_demo_data on summit_demo_batches, attributed to an admin account (not a null/system actor). Nearby security_step_up events use that same account. The log does not prove which physical person initiated it. No removal/rehearsal call was made by the agent in the preceding task.
- Retained batch has 22,259 claim IDs and 12 run IDs but zero retained claim rows. Removal erased ledger/remit/line backups; no original monthly seed script or complete row archive was found in project or retained temporary artifacts.
- User approved rebuilding an equivalent demo, not exact deleted rows. Restored 22,259 tagged synthetic claims and corresponding lines/remits, 12 tagged A/R snapshots, 12 monthly runs and 144 queued engines, Nov 2025–Oct 2026, only on Test Summit. Removed batch history retained; normal claims untouched. First seed attempt failed atomically on an interval literal; corrected seed succeeded.
- Applied live Drizzle 0086_summit_setup_engine_status_gate.sql (source 0088): setup readiness accepts actual engine outcomes done/skipped, not nonexistent complete; report completion remains complete. Verified live function definition. 11/11 focused tests passed; automatic build OK. No new secrets or audit engine/math edits.
- Engine execution requests (all months then Nov/Dec individually) and rollback-only baseline request exceeded database-tool response timeout. Readback still showed all 144 engines queued; transaction completion is unverified. Do not count these as successful calculations or baseline tests. No retries issued after the baseline timeout.
- Finish setup is NOT ready until monthly engine calculations finish, monitoring metrics/alerts are recalculated, score_audit runs, and rollback-only baseline/setup checks pass. No emails/Zoho services invoked; active demo suppression remains installed. Accept real uploads remains Off. No app deployment.

## 2026-10-30 — Finish demo setup action

- Added admin-only Test-Summit control with a six-digit authenticator dialog; fresh MFA proof is checked again inside SQL. Password-only proof cannot authorize it.
- Applied live Drizzle 0085_summit_finish_demo_setup.sql, mirrored as source 0087. Verified function and verification_method column exist. No engine SQL or audit formulas changed; no new secrets.
- Setup calls existing admin_review_exclusion, admin_release_monitoring_review, build_report_payload, report triggers and recovery matching. Report note is Demo data; fictional fixture matches only use fictional test provider. Follow-up remit rows are limited to manifest demo claims; normal claim payments remain untouched.
- The UI first invokes check_only, whose exception rolls back the entire setup subtransaction, then invokes commit only if rehearsal succeeds. Active demo suppression blocks email/conversion/CRM rows; the handler invokes no email, Zoho, AI or webhook service.
- PASS: 11/11 focused Vitest tests for tenant eligibility, all non-admin roles, signed-out refusal, rollback dispatch and SQL error handling. Latest automatic build OK.
- BLOCKED: database showed the batch removed at 11:58:17 UTC while this task was running; its 12 runs and findings are gone. No setup mutations performed by this task. Full transaction rehearsal cannot run on removed fixtures. Restore synthetic demo data before using Finish demo setup.
- Synthetic browser rendering check failed to reach the dialog (mocked MFA session handling); not counted as UI or end-to-end verification. No live deployment requested: user asked for preview only, which updates with source changes.

## 2026-10-30 11:49 UTC — Admin demo continuation blocked

- Real injected-session check: `my_context` returns practice_owner; token has no session_id or assurance claim; `security_active_sessions` returns HTTP 403 / 42501. No credentials or response content logged.
- Playwright restored the injected session without interception, opened /admin/exclusions, and observed /login?next=%2Fadmin%2Fexclusions. Screenshot reviewed. Admin review and step-up are not available to this check despite the user's reported admin sign-in.
- Read-only database check: all 12 manifest monthly runs remain draft, zero published versions, no review clearance. Practice score is read from published report payloads and is not available on Trends yet.
- PASS: tests/summit-demo.test.ts, 4/4 assertions. This does not verify publication, 835 matching, or removal.
- No database mutations, migrations, review decisions, payments, removal, emails, Zoho actions or deployment performed this continuation. Authenticated rollback-only removal remains NOT RUN.

## 2026-10-30 — Summit monitoring demo continuation (incomplete)

- PASS live rollback-only: new non-demo Tier 1, 2025-10-01–2026-09-15, Blue Cross 13.73%, Medicare 7.63%, days in A/R 45.7. Temporary run/findings undone. Script: tests/sql/summit_demo_baseline.sql.
- Applied Drizzle 0083 (source 0085): trusted audit input views hide tagged demo claims/snapshots from non-demo engines, preserving engine bodies/formulas. Monthly demo reads stop snapshots at the run's month.
- Applied Drizzle 0084 (source 0086): original-value payment views for tracked demo follow-up lines, and non-demo automatic start period isolation.
- Recalculated all 12 monthly A/R engines and report payloads. First/last report A/R: 45.5 / 36.1; monitoring measure remains its separate normal calculation.
- BLOCKED: injected browser session is a practice owner, and admin navigation returns to login. No admin review/fictional exclusion decisions or report publication performed; no MFA/session guard bypass.
- NOT RUN: follow-up 835 intake, authenticated rollback-only removal, populated signed-in Trends/Alerts/Recovery, all-role isolation matrix. No recovery payments added. No app deployment.
- No outside messages invoked; active demo outbox suppression remains in force. Accept real uploads stays Off.

## Finexy reference dashboard — 2026-10-19

- PASS: isolated actual practice Dashboard with empty mocked data at 1280px/390px, light/dark; no horizontal page overflow or runtime errors. Floating top pills, 56px icon sidebar, search filtering, account menu, mobile drawer bounds/open/close and logo loading checked. Screenshots reviewed; obsolete black/cream dashboard stylesheet removed after detecting conflicting colors.
- PASS: 10 Vitest appearance/admin-access/sample-data assertions and two Bun audit-safety assertions. The Bun-only test initially failed under Vitest; rerun with Bun passed. Preview build OK after correcting the optional collections-panel prop.
- PRESERVED: existing data queries, permissions, audit calculations, all audit insight panels, CSV export and all setup links. Charges/payments use separate hatched/solid bars, not misleading additive stacking. No banking data or notification counts invented. System theme remains available alongside Light/Dark.
- BLOCKED: available session still redirects to `/login?next=%2Fapp`; real signed-in practice/staff flows and populated-table search/filter/selection/actions not verified. Empty-state isolated checks are not end-to-end verification. No production mutations or security bypass performed.

## Premium workspace presentation — 2026-10-19

- PASS: isolated practice shell at 1280px/390px in light/dark; no page overflow. Sidebar collapses to 76px; navigation search filters to the requested page; account menu exposes Profile; mobile drawer opens and closes, with correct viewport bounds. White REVLENS sidebar mark confirmed in screenshots and computed filter. No runtime errors in this isolated run.
- PASS: 10 Vitest assertions for appearance, admin access rules and fictional hero figures; two Bun browser-audit safety assertions. Initial Vitest invocation of the Bun-only test failed due to runner mismatch; rerun with Bun passed.
- PASS: preview compilation reports build OK. Leaf content routes retain individual metadata; routes without head are outlet-only layouts.
- BLOCKED: supplied authenticated session redirects to `/login?next=%2Fapp`; real practice/staff data flows, per-account preferences and all staff pages were not verified. Isolated visual checks do not establish authorization or end-to-end data behavior.
- No backend, permissions, audit calculations or production records changed. No invented notification counts, KPI deltas or activity added; existing charts and services remain intact.

## Shared design and advanced settings review — 2026-10-13

No backend schema, permissions, audit calculations or production configuration changed during this design task.

| Check                                                                            | Result                       | Evidence / scope                                                                                                                                                                                                                            |
| -------------------------------------------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Appearance preferences and existing sample/auth/admin regressions                | PASS                         | 19 assertions across five test files.                                                                                                                                                                                                       |
| Public layout: home, free audit, login, reset password, security, hearing sample | PASS                         | 24 page states: 1280px and 390px, light and dark; no horizontal page overflow or missing theme selector.                                                                                                                                    |
| Public accessibility                                                             | PASS (automated subset)      | axe WCAG A/AA checks on those 24 states: final run has no violations. Fixed shared footer/button and sample-report contrast; report tables are keyboard-focusable. This is not whole-site accessibility certification.                      |
| Theme persistence and System selection                                           | PASS (public browser)        | Dark selection survives reload; System follows emulated light/dark OS preference. Prepaint script runs before page content; account sync and cross-device loading remain unverified.                                                        |
| Admin settings layout                                                            | PASS (isolated presentation) | Five non-mutating sections × two viewports × two themes = 20 checks; no horizontal scrolling. This does not bypass or prove authenticated admin access.                                                                                     |
| Protected practice/admin settings end-to-end                                     | BLOCKED                      | Restored available session did not establish working authorized settings access; admin ended at login. No account, email, retention, MFA or role changes were submitted. Isolated test app and authorized practice/admin sessions required. |
| Preview compilation                                                              | PASS                         | Latest observed build log reports build OK.                                                                                                                                                                                                 |

### Added settings presentation

- Practice sections: Profile, Security, Notifications, Appearance, Practice, Team & roles, Data & privacy and Help.
- Existing profile, practice editors, MFA, sessions, invitation/removal, BAA download, deletion-request and support services retained. Password change requests identity verification and requires at least 12 characters; appearance/density/motion/tour preferences share the account-aware theme provider.
- Admin-only settings retain the existing internal MFA gate; retention changes have a confirmation dialog and use the existing step-up-protected, logged setting operation. Existing audit-engine settings remain available unchanged.

### Not finished / not verified

- Notification per-type delivery preferences: no existing persistent delivery preference service; shown unavailable, not cosmetic toggles.
- Recent login history and approximate locations: not supplied by the current session service.
- Changing existing practice member roles: no connected practice-owner role-change service.
- Structured account-deletion and data-export queues: existing raw-data deletion queue retained; other requests link to support, not an invented queue.
- Admin sender/provider editing, security policy editing, feature flags and integration status verification: no connected settings services; shown Not verified/Not connected, never key values.
- Account appearance sync, security setting mutations, retention audit readback and all authenticated content pages in both modes: require authorized isolated testing. Existing pages outside the six public pages have not been certified by this run.
- Whole-site no-flash behavior, all charts/legacy presentation overrides and full manual WCAG review remain unverified. Print layout stays light.

Generated 2026-10-13T11:03:05.065Z. Synthetic-only. No production execution or fallback.

PASS means an executed assertion, not an inferred security guarantee. BLOCKED is not PASS.

| Test                                                                  | Result      | Evidence / blocker                                                                                                         |
| --------------------------------------------------------------------- | ----------- | -------------------------------------------------------------------------------------------------------------------------- |
| Production target refusal (7 cases)                                   | PASS        | Process exit 0; inspect locally, output not retained in report.                                                            |
| Synthetic email privacy (12 templates) and log guards                 | PASS        | Re-run: 15 assertions pass, including BAA signer-metadata exclusion and fixed portal link.                                 |
| BAA email delivery without attachment                                 | PASS        | Mocked outbox/provider test passes; no signer query, PDF generation or attachments in outgoing message. No email sent.     |
| Authenticated BAA PDF link security                                   | PASS (unit) | Six mocked tests pass: login, step-up, org-scoped lookup, private bucket, 300-second expiry and fail-closed audit logging. |
| Live BAA portal download and audit readback                           | BLOCKED     | Separate test-project credentials/app unavailable; no production storage or email operations executed.                     |
| File inspection (11), disclosure (5), auth policy (6), admin gate (4) | PASS        | Process exit 0; inspect locally, output not retained in report.                                                            |
| 835 / 837P / CSV parser regressions                                   | PASS        | Process exit 0; inspect locally, output not retained in report.                                                            |
| Golden engine staged script                                           | BLOCKED     | Separate TEST_SUPABASE_URL / TEST_SUPABASE_SERVICE_KEY absent or unsafe; no backend contacted.                             |
| Existing transactional RLS SQL script                                 | BLOCKED     | Separate TEST_SUPABASE_URL / TEST_SUPABASE_SERVICE_KEY absent or unsafe; no backend contacted.                             |
| Every-table tenant read/write matrix                                  | BLOCKED     | Separate TEST_SUPABASE_URL / TEST_SUPABASE_SERVICE_KEY absent or unsafe; no backend contacted.                             |
| 20-concurrent audit load test                                         | BLOCKED     | Separate TEST_SUPABASE_URL / TEST_SUPABASE_SERVICE_KEY absent or unsafe; no backend contacted.                             |
| IDOR: report / upload / signed URL / support thread                   | BLOCKED     | Separate TEST_SUPABASE_URL / TEST_SUPABASE_SERVICE_KEY absent or unsafe; no backend contacted.                             |
| BAA: UI / server / storage                                            | BLOCKED     | Separate TEST_SUPABASE_URL / TEST_SUPABASE_SERVICE_KEY absent or unsafe; no backend contacted.                             |
| Sensitive-action step-up                                              | BLOCKED     | Separate TEST_SUPABASE_URL / TEST_SUPABASE_SERVICE_KEY absent or unsafe; no backend contacted.                             |
| Persistent rate limits and 30-minute lockout                          | BLOCKED     | Separate TEST_SUPABASE_URL / TEST_SUPABASE_SERVICE_KEY absent or unsafe; no backend contacted.                             |
| Internal-role MFA through real endpoints                              | BLOCKED     | Separate TEST_SUPABASE_URL / TEST_SUPABASE_SERVICE_KEY absent or unsafe; no backend contacted.                             |
| Provider email verification and complete logs/errors PHI scan         | BLOCKED     | Separate TEST_SUPABASE_URL / TEST_SUPABASE_SERVICE_KEY absent or unsafe; no backend contacted.                             |

## Observed failure and correction

The reproduced failed body text was: “Patient, Test 0115 signed BAA version 1. You can view and print a copy any time in the portal.” The name came from generator-only signer metadata and triggered the known-name detector; no real patient email was sent.

The BAA email now contains only “Your Business Associate Agreement was signed.” and a link to `/app/baa`. Signer name/title, practice metadata, version, timestamp/IP and PDF attachments are excluded from that email. The outbox no longer fetches signer records or generates attachments.

The portal offers Download signed PDF after authenticated practice access and fresh identity verification. The server scopes the agreement to the current organization, generates the signed copy in the existing private uploads bucket, logs `download_baa` using identifiers only, and issues a signed URL expiring in 300 seconds. Public buckets or failed audit logging block the link. No schema/policy or audit-calculation changes.

Re-run command: `bunx vitest run tests/email-phi.test.ts tests/baa-email-delivery.test.ts tests/baa-download.test.ts tests/disclosure.test.ts` — **27/27 PASS** (15 privacy, 1 delivery, 6 download, 5 disclosure). Preview build OK. These are local synthetic/mocked checks, not live provider, storage, RLS or portal end-to-end certification.

## Coverage limits

- Local policy tests do not prove hosted rate limiting, lockout duration, MFA or step-up.
- Every-table SQL deliberately fails for missing B-tenant fixtures; zero rows are not accepted as proof. Shared/reference and service-only tables need explicit permissions review.
- IDOR tests require successful B-owner read controls before A-owner denial.
- UI-before-BAA, expired step-up, persistent limiter boundaries and log/error capture require further isolated-app fixtures; these are not certified by the current harness.
- Existing golden/load scripts can run longer than ten minutes; this runner records timeout as FAIL rather than asserting completion. Run long stages separately with the same target guards.

## Run

See tests/integration/README.md. No secrets or PHI retained in this report.

## Playwright journeys and Accessibility Review (axe)

| Check                                                                                                                         | Desktop 1280px | Mobile 390px | Result detail                                                                                                          |
| ----------------------------------------------------------------------------------------------------------------------------- | -------------- | ------------ | ---------------------------------------------------------------------------------------------------------------------- |
| Owner signup → actual email verification → onboarding → BAA → synthetic EDI → audit → masked print PDF with step-up → support | BLOCKED        | BLOCKED      | Separate test project, paired test app, role fixtures and captured test email inbox required; no production execution. |
| Member upload deletion denied in UI and server                                                                                | BLOCKED        | BLOCKED      | Separate test project, paired test app, role fixtures and captured test email inbox required; no production execution. |
| Coder accept/edit/reject and Tier 2 release lock                                                                              | BLOCKED        | BLOCKED      | Separate test project, paired test app, role fixtures and captured test email inbox required; no production execution. |
| Admin support reply round-trip and security center                                                                            | BLOCKED        | BLOCKED      | Separate test project, paired test app, role fixtures and captured test email inbox required; no production execution. |
| Admin exclusion review release block                                                                                          | BLOCKED        | BLOCKED      | Separate test project, paired test app, role fixtures and captured test email inbox required; no production execution. |
| Sales organizations with no synthetic PHI                                                                                     | BLOCKED        | BLOCKED      | Separate test project, paired test app, role fixtures and captured test email inbox required; no production execution. |
| Axe main public/practice/admin pages                                                                                          | BLOCKED        | BLOCKED      | Separate test project, paired test app, role fixtures and captured test email inbox required; no production execution. |

Accessibility severity counts are unmeasured, not zero. No accessibility fixes applied without executed findings.

### Accessibility Review: code findings (not executed axe results)

**Critical count: 1 observed in reviewed code**, not a whole-project count.

| Severity | File / component                                     | Finding and impact                                                                                                 |
| -------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Critical | src/pages/admin/QaReview.tsx / finding selection     | Clickable div lacks focus/role/keyboard activation; keyboard-only users cannot directly select arbitrary findings. |
| Warning  | src/pages/admin/QaReview.tsx / review wrapper        | 960px minimum width can overflow 390px.                                                                            |
| Warning  | src/components/upload/UploadCenter.tsx / report type | Label is not associated with select; screen readers cannot identify the control reliably.                          |
| Warning  | src/pages/admin/QaQueue.tsx / practice filter        | Select lacks an accessible label.                                                                                  |

Python syntax and seven production-refusal tests PASS. No application changes made; fixes should start with the critical keyboard issue. Axe on the separate project remains BLOCKED. Fixture/run instructions: tests/integration/PLAYWRIGHT.md.

## Two-step sign-in follow-up (Oct 15 2026)

| Check                                                                                                                                                                                                                   | Result                                                                                                                                                                                                                         |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Rule tests (staff always need code, practice opt-in, 10-min pending, 10 recovery codes)                                                                                                                                 | PASS (7/7)                                                                                                                                                                                                                     |
| Staff (admin/coder/sales) calling server turn_off directly is rejected (403, no factor removed) — tests/mfa-staff-turn-off.test.ts                                                                                      | PASS (3/3)                                                                                                                                                                                                                     |
| Staff removes own factor directly via sign-in service → detected within the hourly check, staff signed out everywhere, "staff MFA removal blocked" event + admin alert — supabase-source/tests/staff_mfa_guard_test.sql | BLOCKED live (needs isolated test project). The sign-in service does not allow app rules on its authenticator table, so removal is detected and neutralised, not prevented; the forced re-setup at next sign-in stays in place |
| Admin reset of a coder: one-time 2-minute approval written before removal, deleted after — tests/mfa-staff-removal-guard.test.ts                                                                                        | PASS                                                                                                                                                                                                                           |
| Practice user turning two-step off works, no approval involved — tests/mfa-staff-removal-guard.test.ts                                                                                                                  | PASS; SQL check BLOCKED live                                                                                                                                                                                                   |
| Unverified setup cleanup never raises an alert — staff_mfa_guard_test.sql                                                                                                                                               | Logic PASS (only verified factors counted); live BLOCKED                                                                                                                                                                       |
| Staff settings hide Disable and show required-MFA message (disable last change reverted)                                                                                                                                | PASS (code); live check BLOCKED                                                                                                                                                                                                |
| Typecheck                                                                                                                                                                                                               | PASS                                                                                                                                                                                                                           |
| Pending QR not in browser storage (moved to encrypted server table, 10-min expiry)                                                                                                                                      | PASS (code review: no sessionStorage/localStorage in MFA code)                                                                                                                                                                 |
| Practice: On → QR → code works; Off requires code → next login no code; On again → new QR, old code fails                                                                                                               | BLOCKED – needs signed-in test account + phone authenticator                                                                                                                                                                   |
| Recovery code works once, second use fails                                                                                                                                                                              | BLOCKED – needs live account (server marks code used atomically)                                                                                                                                                               |
| Admin resets practice user and coder: sessions end, email queued, setup required                                                                                                                                        | BLOCKED – needs live admin with code + test users                                                                                                                                                                              |
| Staff aal1 redirected to /mfa on admin routes                                                                                                                                                                           | PASS (code path: guards + dashboard/security gates navigate to /mfa); live check BLOCKED                                                                                                                                       |
| Coder/sales open My account; no Turn off                                                                                                                                                                                | BLOCKED live; code shows staff message instead of Turn off                                                                                                                                                                     |

## 2026-10-29 — Test-organization uploads and 60-second download links

Setup: "Accept real uploads" = Off (checked live). Test flag set only on the practice of the fizarashid456 account; the fizarashid995 practice stays real (`is_test=false`). The flag is changed only through `admin_set_org_test` (admin + step-up, audit-logged).

Live database, changes rolled back afterwards (nothing saved), checked as each user:

| Case                          | uploads_open() (UI + server gate) | Storage insert (uploads bucket policy) | register_file (server)                                                      |
| ----------------------------- | --------------------------------- | -------------------------------------- | --------------------------------------------------------------------------- |
| Test practice (fizarashid456) | true                              | ALLOWED                                | passed the upload gate (stopped later at the synthetic probe's report type) |
| Real practice (fizarashid995) | false                             | BLOCKED (42501)                        | BLOCKED: "Uploads open soon…"                                               |

Badges: "TEST ORGANIZATION" in the admin organisation list and detail page, and a banner at the top of the Test practice's portal.

Downloads: access is checked again each time a file or BAA is opened (current membership/role); removed users get "Access removed" (unit tests). After the check, a 60-second link is issued. A synthetic 40 MB PDF (no patient data) downloaded intact in 5.9 s through a 60-second link; the same link returned 400 after 65 s; the file was deleted afterwards.

Not verified: the upload page in a browser signed in as each user; a removed user clicking a link in the browser.

## 2026-10-29 — SAM.gov reload

Live start step (download + unpack) no longer exceeds the worker memory limit. The automatic step chain was cut off at ~138 s (gateway 524), so the remaining steps were driven one at a time with the operator-only single-step mode. Result: version SAM_Exclusions_Public_Extract_V2_26302.ZIP, 133,901 active individual rows, loaded 16:24:34 UTC, no leftover staging files. Peak memory was not measurable from the available logs.

## 2026-10-29 — Claim scrubber / Payer contracts errors

- Cause 1: `register_scrub_file` raised 42702 (`id` ambiguous) → every claim-scrubber upload failed. Fixed (Drizzle 0079 / source 0081). Live rolled-back re-run as the Test practice user: OK.
- Cause 2: `contract_dashboard` raised 42702 (`v` ambiguous) → Payer contracts always errored. Fixed (Drizzle 0080 / source 0082). Live rolled-back re-run: OK.
- Empty claim list now reads "No unsubmitted claims yet — upload an 837P file to start".
- Synthetic browser check (mocked data) at 1280 light / 390 dark: Claims, Appeals, Payer contracts, Recovery all render inside the portal shell, including when every lookup fails.
- tests/plpgsql-ambiguity.test.ts passes.

## 2026-10-29 — Error log, orphan files, full suite

- Why logs were empty: backend log search returned zero rows for every source (platform log feed unavailable to us), and the failing calls were browser→database calls that never pass through our server, so nothing of ours recorded them.
- Fix: new `server_errors` table (code, function, time, org id; admin-read only; server-only writes) fed by every failed database/service call from the app (`/api/public/rpc-error`, signed-in only, org looked up server-side, 60/min per user) and by unhandled request errors. Admin → Security center shows "Server errors · last 24 hours".
- Proof: harmless test error (`harmless_test_error` / `TEST_001`) recorded at 16:49:50 UTC; unsigned request → 401; non-fixed function text → 400.
- Orphan storage files (stored, no file record): 19 total — Test practice 8, real-marked Summit (dfb6c8fe) 11 (all 5 Oct). Deleted only the Test practice's 837P (`SummitTEST_837P_claims.txt`). Other 18 kept pending approval.
- Full suite: Vitest 57/57 files, 375/375 tests passed. Bun audit-math files: 6 pass, 5 skipped (need a disposable database), 0 fail.
- Quick security scan: 13 findings, all previously dismissed; no new ones. Deep scan started.

## 2026-10-30 Plan-based features

- Database gate (rollback-free checks on Test Summit, plan switched Free → Monitoring with audit-log entries): Free owner BLOCKED on appeals, recovery, monthly metrics, alerts, scrubber, contracts, connections; allowed on reports, audits, report appeal list, my_context. Admin allowed on paid paths for the Free practice. Monitoring owner allowed.
- Signed-out and signed-in Data API requests verified still working after the hook (a ~1 minute signed-out error was found and fixed by migration 0090).
- tests/plans.test.ts 4/4. Browser UI (menu, unlock card, Talk to us) not verified: preview sessions cannot be minted for the practice account.
- Plan check timing (2,000-call loops): signed-out ~9 µs, signed-in non-paid ~14 µs, signed-in paid ~0.1–0.3 ms. Fail-safe drill (plan lookup broken inside a test): non-paid passed, paid refused, no API error. Incident 15:37:34–15:38:20 UTC: 4 failed requests, all our own curl checks; no real user affected.
