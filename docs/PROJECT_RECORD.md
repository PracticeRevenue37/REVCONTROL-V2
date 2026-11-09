PROJECT BRAIN — read this before every task. Also save it as docs/PROJECT_RECORD.md and link it from AGENTS.md.

== PRODUCT ==
Revlens by UControl Billing (project name "RCM Audit Lite"): a free, dollar-based revenue-cycle audit for US medical practices (dermatology and hearing care), with paid Monthly Monitoring and Tier 2 chart review.
Live: rcm-audit.lovable.app · Preview: preview--rcm-audit.lovable.app
Stack: TanStack Start + Lovable Cloud (Supabase: Postgres, auth with two-step, storage, scheduled jobs). Instance: Tiny.
People: Fiza Rashid (builder, gives all instructions), Touseef Riaz (CEO, final business decisions), Mesum (UI/UX), Aliza (QA).

== WHAT IS BUILT ==
Phases 1–3 of the prompt pack: environments, audit queue, monitoring/logs, security hardening, data quality gate, tests, Appeals, Recovery ledger, data connectors, Monthly Monitoring, Zoho CRM link, Turnstile, SAM.gov list, Claim scrubber, Payer contracts, AI coder assistant, Enterprise (groups, partners, API), feature switches, report versions, feedback, free vs paid plans (enforced on the server), Test organization flag, soft launch ("Accept real uploads" Off).

== DECISIONS ALREADY TAKEN (do not change without Fiza's approval) ==
- 6 Nov 2026, Fiza: Recovery service is PLAN ONLY until approved; reuse existing contract pricing/import/Appeals/Recovery, preserve engine SQL and golden 130 lines/$861.02, no AI for remittance lines and no Stripe. Fee percentage has no default and applies only to additional 835-evidenced recovered cash. New synthetic fixtures belong in a separate TEST practice (explicit answer), not Summit; preserve Summit golden inputs. Proposed rules/schema/screens remain subject to plan approval.
- 6 Nov 2026, Fiza: professional app emails must use revlensucontrolbilling@gmail.com through the linked Gmail connection (GOOGLE_MAIL_API_KEY). Preserve the agreed shared templates and no-PHI/no-dollar safeguards. Sender settings saved; one synthetic professional template sent to the same Gmail address and verified in INBOX, with the requested From address; 26 email tests pass. Code not published. Hosted authentication emails use their own delivery configuration, not this app sender.
- Summit Test practice is reserved for the golden audit only. Upload experiments belong in a separate Upload Lab TEST practice under its own verified +lab account; never move Summit's owner profile or bypass signup, email verification or admin Test-flag approval.
- Golden QA: authoritative Blue Cross underpayment target is 130 lines / $861.02. The uploaded synthetic_data.zip with 132 / $872.58 is obsolete and MUST NOT be used. Use the authoritative golden_expected.json for the final pass/fail comparison.
- Modifier performance proposal: remove or safely bypass demo isolation only after current-view/base-table Tier 1 result-equivalence evidence and explicit approval; preserve engine rules/dollars, and do not add indexes unless the post-change plan proves a need. Fiza starts the audit herself.
- AI never sees patient data in appeal letters; AI fills only templates with blanks. Dollars always come from rules, never from AI.
- Appeals: coders and admins only (not sales). Group/partner admins see published summaries only.
- Contract benchmark: commercial below 120% of Medicare flagged; Medicare Advantage 100%; Medicaid excluded.
- Monthly reports publish automatically, but are HELD for review on a high alert, data quality under 90, or an exclusion match.
- Recovery ledger counts only money that can come back; prevention is tracked in Trends.
- Tracking: no Lovable scripts; Google Tag Manager only on public pages after consent.
- Staff (admin, coder, sales) two-step is always required and cannot be turned off; practice users may turn it on/off.
- Status page and Stripe are switched off. Company SSO built but not configured.
- SAM.gov reloads once a day (key allows about 10 calls a day).
- Database size stays Tiny until the CEO decides.

== HOUSE RULES (always) ==
1. Never change audit engine SQL or audit/dollar math unless the prompt explicitly says so.
2. Every database change = one numbered migration; list the exact SQL in your reply.
3. Never use or create real patient data. Test only in TEST organizations (the Summit test practice of fizarashid456@gmail.com) and clean up after.
4. No secrets, keys, passwords or PHI in code, logs, chat, emails or error messages. Secrets only in the secrets form.
5. Never type passwords or two-step codes, and never bypass security checks. Fiza signs in herself.
6. Do not publish unless the prompt says "publish".
7. Keep "Accept real uploads" Off for real practices until Fiza says otherwise.
8. Every change works on desktop and 390px mobile, in light and dark mode.

== WHEN SOMETHING GOES WRONG OR IS UNCLEAR — STOP AND ASK ==
Stop and ask Fiza BEFORE acting if:
- an error appears that you cannot clearly explain;
- a request conflicts with this record, the house rules, or an earlier decision;
- a fix would touch audit math, security, access rules, billing/plans, or delete data;
- a change could cost money (database size, more scheduled runs, paid services);
- you would need to guess a business rule, a number, or a payer rule;
- a test cannot run (blocked, no access, no test data).
How to ask: one short question in simple words, with 2–3 options and your recommendation. Do not continue that part until she answers. Other safe parts of the task may continue.

== HOW TO REPORT EVERY TASK ==
Short and simple English (Fiza may ask for Roman Urdu):
1. What was done.
2. What was tested and the result (pass/fail with numbers).
3. What was NOT done or NOT checked, and why.
4. Risks or decisions needed.
5. Files changed and migrations (exact SQL).
Never say "done" for something you did not verify.

== SIGN-IN WAIT RULE (2 Nov) ==
- Server-side per email (24-hour window): 3 wrong -> 1 min; 5 -> 2 min; 6 -> 3 min; each of 7-9 -> 15 min + security email to the owner (links only); 10 -> account locked until an admin unlocks it (existing Unlock). Per IP (shared clinics, 2 Nov, migration 0097 / source 0099): wrong attempts are counted across all emails; an IP wait starts only at 20 wrong attempts or 5+ different emails within 1 hour; first IP wait 5 min, then 15 min max, never permanent; admin alert each time an IP hits the limit. Sign-in link and reset requests: max 3 per email and 10 per IP per hour; they never reset any wrong-password counter, and a successful sign-in resets only that person's own email counter.
- A successful sign-in resets the email counter (not the IP counter). Staff (admin, coder, sales): same rules plus an admin alert at 5.
- The page builds the message and the m:ss countdown from the same remaining seconds; "Forgot password?" and "Email me a sign-in link" stay available while waiting and never reset the counter. Messages never say whether an email exists.

== CURRENT OPEN ITEMS ==
- 6 Nov 2026: Recovery service plan approved; expected answers saved in docs/recovery_service_expected.json before implementation. Disposable-test prerequisite blocked: Docker unavailable and TEST_DATABASE_URL/TEST_SUPABASE_URL absent. Do not apply financial/access migrations to live as a substitute. No new service schema, uploads, fees or publication yet.
- Claude repair (9 Nov 2026; deadline 30 Nov): unpublished code now uses one shared claude-sonnet-5-5 execution setting for direct Tier 2, report summaries and preflight; old per-feature overrides/prompt-model metadata no longer select execution models. Replacement ANTHROPIC_API_KEY securely saved Nov 9; a real Claude summary/model-quality check remains unverified. Published health returned AI OK at 11:18:03 UTC, but configuration/error-history health is not an actual Anthropic connection test. Do not claim AI is restored or promote based on synthetic HTTP mocks.
- Real-client file removal: add an audited, stepped-up admin "Remove file and its data" action that deletes only that file's exclusive contributions and preserves rows supplied by another retained file. Not implemented.
- Upload content hashes now skip identical direct files and ZIP members within the same practice; different-content names retain Replace/Keep both. Existing historical uploads require server hash backfill. Replace is still NOT atomic and remains open (all-or-nothing).
- Temporary upload cap: 50 MiB (52,428,800 bytes), introduced with content-security validation rather than this duplicate migration; the earlier 200 MiB registration cap did not reflect parser limits. Keep 50 MiB while ingestion buffers whole files/decoded text. Larger-file plan: resumable direct-to-private-storage upload, incremental server SHA-256/content scan and CSV/X12 parsing in bounded batches, ZIP extraction with bounded per-member streaming, then atomic staged import; validate peak memory and recovery before raising the cap. No larger-file support claimed yet.
- Email sender/domain verification remains open (checked 9 Nov 2026): published and preview email health both report OK / 100% over 24 hours; the old 0% delivery observation is no longer current. Fiza reports own-domain sending, but the current provider/From address and provider-dashboard SPF/DKIM/DMARC have not been verified. Gmail remains supported in code and its connector is still linked. Do not close or claim complete migration until the active sender and hosted sign-in mail configuration are independently confirmed.
- Supabase HIPAA plan and vendor BAAs (Supabase, Anthropic, Resend): required before real patient data.
- Audit comparison vs expected answers remains open. Duplicate fixture-definition question CLOSED Nov 9: docs/golden_expected.json expects 6 cross-claim duplicate lines (CLM501424–CLM501429); 8 is the separate same-claim two-primary-biopsy issue, not duplicate lines. No fixture/engine/math changes.
- Free vs paid menu: visual check, then publish.
- Slow demo-isolation step: 2 Nov rolled-back check on Test practice shows identical inputs and results through view vs base tables; Modifier use 42 ms on base tables vs >5 min (timed out 6 times) through the view. CLOSED 2 Nov: approved and applied (migration 0096 / source 0098) - all 13 engines read base tables; demo builder disabled in UI, server and database (inserts into summit_demo_batches blocked). Any future demo must be built in a separate organization that never mixes with audits. Daily SAM.gov reload as scheduled steps.
- Audit queue (migration 0096): a check that fails after its retry now closes for good, marks the audit failed and alerts admins; previously missing-queue recovery restarted it every ~15 minutes forever. Admin alert emails depend on the email domain item above.
- Staging + GitHub setup; Supabase-level CAPTCHA.
- Upload Center: ZIP upload fix, CSV header auto-detect, duplicate-file handling, wrong-practice warning.
- 2 Nov upload safeguards: migration 0099/source 0101 removes optional mapping as an audit blocker while enforcing required items 1–3; files parsing/quarantined for 10 minutes fail durably and create admin alerts via existing minute maintenance (up to one extra minute before display). Late completion and same-row retry are rejected; upload again. Synthetic tests: 63 unit, 4 parser, local rollback-only timeout/readiness assertions passed. Admin email delivery and authenticated browser flow unverified.
- Revised cleanup completed (2 Nov): no reprocessing. Kept claims_837p.txt as golden X12 source, cpt_frequency.csv, leie_sample.csv, UControl-Test-Data_1.zip and seven Oct 30 files. One guarded transaction removed only 16 TS claims/29 lines, 26 remits/26 denials, 2 A/R, 51 fee rows, 2 staff, 42 CPT-frequency rows and 13 Summit_TEST file records. User clarified keep the other 27 CPT rows. Golden CLM claims/lines and retained file records had identical before/after fingerprints; period checked inside transaction at 1429/1913, no parsing/quarantined files or active audit. Cleanup audit event appended with null actor (tool maintenance, no admin impersonation). Stored upload objects were not removed. No schema/engine/math changes, reprocessing, audit start or publish. Upload Lab TEST remains pending normal signup/verification; no account created.
- Backend logs were empty for 24h: logging must record server errors (no PHI).
- Homepage performance (Lighthouse 32 on mobile).
- Lesson from incidents: changes go straight to the live database; avoid heavy jobs on Tiny and test risky changes on staging first.

FIRST TASK NOW: save this file, then reply with (a) a 5-line summary of how you understand the project, (b) anything in this record that conflicts with the current code or settings, (c) your top 3 risks right now. Do not change any code in this task.
- 2026-11-03: Monthly monitoring runs had no checks queued (run 4a75fcf0 stuck 9 h). Fixed in migration 0100 / source 0102: monitoring creates the same 12 checks as a normal audit; any run idle 15 min with nothing queued fails with admin alert; Test practices are skipped unless named deliberately. Open: OIG LEIE reload (3 Nov 07:00 UTC) left no record; dataset still shows 5 Oct load, status "running".
- 2026-11-03 (follow-ups): OIG reload did run at 07:00 UTC but its nested request chain died after 39,000 of ~80,600 rows, leaving those rows mixed into the live list (119,544 = 80,544 old + 39,000 partial; 44 exact repeats in the old list) and status stuck "running". Fixed (migration 0101 / source 0103): monthly job only downloads + stages; the every-minute worker copies one 15,000-row part per minute into ref_leie_staging; leie_activate swaps the live list in one transaction only when complete, deduped on name/DOB/NPI/exclusion date; >2 h stuck fails and cleans up; failures alert admins. Reload run 3 Nov 15:24 UTC: 80,627 rows staged, 80,583 active after dedupe, ~4.3 min. Monitoring months with 0 claims create no audit, show "No new data for [month]" on Trends and email admins once. Admin alerts grouped to one per kind per day. SAM daily 3 Nov: V2_26307, 133,925 rows, done 15:32 UTC.
- Golden expected results: docs/golden_expected.json (authoritative; synthetic_data.zip with 132 / $872.58 is obsolete).
- Golden updates 2026-11-04 (Fiza): unspecified Alice 18.15%/Bob 37.89% (description says "unspecified", denominator lines with a diagnosis); E/M benchmark 24.84% labelled "CMS peer distribution (2024)"; Carol Zztest test-environment-only, NOT APPLICABLE on live lists. Notes in golden change_notes.
- 2026-11-04 approved ICD date fix: applied Drizzle 0104/0105/0106 (source 0106/0107/0108). FY2026 October and April official order files each loaded 98,186 rows/74,719 billable in sequential 500-row staging writes, activated only after validation; measured 110.662s/106.650s. Shared order-file SHA256 6dc95c9c7e96c734806e1682f4bf9df76251d60e99199bba0d375ba3dd11026b; archives have different hashes. FY2027 existing 98,403 rows preserved with unverified legacy provenance. Diagnosis selection now uses service-date release; no changes to other engines or unspecified definition. Read-only Summit confirms zero invalid lines, ten missing diagnosis lines; unspecified 18.15%/37.89% unchanged. Future imports use saved 5,000-row parts / 500-row writes, worker leases and validated atomic activation. Full audit rerun blocked: no active authentic preview viewer; do not bypass auth or mint a replacement session. No publish or golden-file edits.
- 2026-11-04 approved reload fixes: manual and scheduled OIG use the same staged path; SAM reserves saved work and imports one 15,000-row part per worker tick with a lease, isolated table and atomic activation. Every reserved SAM/OIG reload keeps start/finish/version/row/error results in admin-readable ref_reload_runs; unchanged historical runs are not fabricated. Applied 0102/source 0104 and 0103/source 0105 (OIG retry-part tags). Empty monthly outcomes return skipped / No new data and never reach enqueue with a missing run ID. Worker wakes for reloads even without audits. 27 synthetic tests plus disposable rollback SQL pass; no real reload/audit/start/publish in this task. Current lists remain LEIE 80,583 and SAM 133,925; Summit 1,429/1,913. Authentic button and next scheduled-run verification remain open.
- Historical review Nov 4: October 30 reset audit log at 15:22:17 UTC records Fiza as actor and older audit IDs are missing; requested $22,721 audit at about 15:50 UTC cannot be linked conclusively. The 16:09:56 run bc08a712 still exists, failed (Modifier timeout), not deleted. Zero retained exclusion job/check records overlap Nov 3 07:00–15:28:44 UTC. Full 104-applied-entry inventory: docs/LIVE_MIGRATION_INVENTORY_2026-11-04.md. Source mirror extra signup file and five byte-divergent pairs found; defer repair until signup provisioning confirmed; do not rewrite applied Drizzle history.
- 2026-11-04 (Fiza): golden single source is docs/golden_expected.json (generator copies it; tests/golden_single_source.test.ts guards). FY2027 ICD-10 reloaded from CMS as FY2027-October-verified (order-file SHA256 38981fb2…265f, archive 91c6c9d1…4965, 98,403/74,879, identical to legacy rows; legacy marked superseded). Exclusion "different person" clearances are remembered per person + exact record; past clearances were not backfilled.
- 2026-11-04 (Fiza): Source migration copy realigned 1:1 with the live list (source N = live N-1, byte-identical, guarded by tests/migration-mirror-and-appeals-export.test.ts). Cause: extra source 0038_signup_attempts (table created outside the live history) plus 5 edited copies (0049 SAM copy lacked ref_sam grants). Signup table now recorded live as 0114 (idempotent). Appeals CSV = same rows as the Appeals screen with readable labels; Upload Replace all-or-nothing (0115). Not published, awaiting Fiza.
- 2026-11-04 (Aliza): AI secrets by feature — Audit Guide chat: Lovable AI gateway (LOVABLE_API_KEY, no patient data). Chart review (Tier 2) and report summary: direct Anthropic under the BAA-covered organization (ANTHROPIC_API_KEY). Decision: do not move report summary to the gateway; all three stay as they are. Key replacement pending from the BAA Anthropic organization.
- 2026-11-04 (Aliza) security review: role x table x action isolation matrix (tests/sql/role_isolation_matrix.sql, in CI) found A1/C/D/F#1/F#2/F#3 plus visitor grants; fixed by live 0116/0117 (source 0117/0118). Data-quality lines: practice, admin, assigned coder (session+two-step); summary also sales; snapshot server/admin only (start-audit uses the server client). Sales see monitoring alerts only for published months. Profiles: users edit full_name/phone only; tickets: status only. get_setting server-only; visitors hold no table grants except status_incidents read. Booking webhook takes X-Webhook-Token header (timing-safe); ?token= accepted until 11 Nov 2026 15:00 UTC, then remove. search_path stays public. Not published.
- 2026-11-04 (Aliza): sales may read the data-quality summary (counts only) for ALL practices for now — revisit when real sales staff join. No booking tool connected yet (Calendly/Zoho Bookings pending); when connecting it, send the X-Webhook-Token header (the same value as the BOOKING_WEBHOOK_SECRET secret); ?token= stops on 11 Nov 2026 15:00 UTC. Publishing 0116/0117 approved; later: matrix must assert the 682 recorded checks and seed the 9 skipped tables, then run in CI. Published 2026-11-04; live checks after publish: health 200 (database/storage/AI/queue/CRM ok, email degraded — 0% delivery, known open item), /login serves, and the deployed chunks contain the exclusion modal, reverse-confirmation, cancel-request, unlock-message and RecoveryLedger "Partly recovered"/"Won – awaiting" markers, confirming the live snapshot includes the same batch as the start-audit snapshot change.
- 4 Nov 2026 (Aliza, Q6): Support tickets: admin only (minimum necessary). Revisit if a dedicated support role is added. Admin also needs a valid session and two-step sign-in.
- 5 Nov 2026 (Aliza): Tier 2 2e95da86 synthetic chart-note fixture covers all 20 existing sampled encounters without changing billing. Primary cases: 3 correct, 3 overcoded, 2 undercoded, 2 missed modifier, 1 missing signature; nine extra supported controls. Approved second modifier case also omits the entire E/M (CLM500623), explicitly labelled in docs/tier2_expected.json. Every PDF says "SYNTHETIC TEST DATA – NOT A REAL PATIENT"; expected answers stay outside the upload ZIP. No notes uploaded, no AI call, no database mutation or publish. Existing CLM500131/CLM500377 note-unavailable statuses were not changed.

## Email sender decision (6 Nov 2026, Aliza Javed)
- Email via Gmail is TEMPORARY for testing. Before real clients: own domain + Resend (or similar) with SPF, DKIM, DMARC, and BAA where needed.

### Read-only email verification (9 Nov 2026, Fiza)
- Fiza reports the owned email domain is now sending; it supersedes Gmail as the intended sender. No sending configuration was changed in this check.
- Published and preview /api/public/health returned email OK and 100% 24-hour aggregate delivery; this does not identify the provider or prove inbox delivery/domain authentication.
- Provider and From are server secrets (EMAIL_PROVIDER, EMAIL_FROM_ADDRESS, EMAIL_FROM_NAME); values were not exposed. No non-secret email.provider/email.from* settings were found in engine_settings. Gmail connector and GOOGLE_MAIL_API_KEY remain configured; Gmail selection/MIME/send code remains in src/backend/fns/email-delivery.server.ts. Full Gmail removal cannot be confirmed and is not complete in source/configuration.
- Lovable-managed email tooling reports no sender domain configured for this project; no accessible Resend/Postmark connection or provider dashboard was available. SPF, DKIM and DMARC remain unverified, not failed. Do not change the domain from this unrelated workspace list.
- App upload/alert/invite/report/security notices share deliver(); hosted signup/reset/sign-in-link emails use Auth separately, so their sender is unverified. No payment-receipt template exists in the current app template catalog; receipt delivery is not certified. Signed BAA PDF attachments are outside the body-only privacy scan.
- tests/email-phi.test.ts: 18 passed. Temporary read-only scan enumerated all 21 EMAIL_TEMPLATES and checked subject, HTML and plain text against synthetic patient-name/DOB/member-ID/amount fields: 21 passed, 0 failed. Full suite: 552 Vitest + 6 Bun = 558 passed, 9 skipped, 0 failed; database-dependent golden checks not run. No database writes, sends, connector/settings changes or publication.

## Recovery fee decision (6 Nov 2026, Aliza Javed)
- Recovery fee model (percentage of recovered cash) is display-only in the ROI view and must be reviewed by a lawyer before any use for billing. It is never charged, invoiced or emailed automatically.

## Scanned-note OCR rules (6 Nov 2026, Aliza Javed) — for later, service not built
- Use OCR text only when OCR confidence is high AND the claim number from the file name is found on the page.
- Otherwise mark the visit "Needs review — scan quality too low"; never send the page image to AI.
- Fax-quality pages always go to "Needs review".

## Decisions needed from Sir
- OCR service hosting (AWS Lambda or Google Cloud Run) and signing that host's BAA before any real patient page is processed.

## Quick Wins + Recovery Autopilot corrections (9 Nov 2026, Fiza; backup done, go given)
- Migration 0132 (source 0133): reports.quick_wins jsonb column; report_free_view keeps quick-win titles+count only for Free; appeal_status_events gains kind ('status'/'payment_posted') + remit_id; appeal_set_status no longer accepts a typed recovered amount (p_recovered deprecated/ignored, lost=0, won target = denied amount); appeal_remit_candidates + appeal_link_remit (recovered dollars only from the practice's own 835 line: same claim line, paid>0, check date after sent; payment_posted event with remit evidence; recovery ledger updated with the same 835 rules as the automatic match); overturn_rates table (deny-by-default, service_role only) with nightly overturn_rates_compute suggestions (flag-gated per practice) and admin_overturn_rates/admin_decide_overturn_rate (require_admin + fresh step-up + 140-char reason; approval writes the existing denials.overturn_rate engine setting — engine SQL untouched, golden unchanged while nothing is approved); build_crm_payload adds quick-win titles+count only.
- New Product switches, all default OFF: quick_wins, recovery_autopilot, overturn_rate_suggestions.
- Code: src/lib/quick-wins.ts (deterministic top-5; compliance/info/exclusion/possible_match/chart_review/no-dollar findings never qualify), run-audit publish stores quick wins, appeals service remit_candidates/link_remit actions, AppealsWorkbench (amount field removed; Link remit modal), EngineSettings "Win rates" tab, report Summary Quick Wins block (web+print), daily-jobs hourly computes suggestions.
- Tests: tests/quick-wins.test.ts (5 new); overturn_rates added to tests/sql/role_isolation_matrix.sql as server-only. Full suite: 580 Vitest + 6 Bun = 586 passed, 9 skipped, 0 failed. Golden 130/$861.02 and the SQL isolation matrix run only in the disposable CI stack (not executed here). Not published.

## On/off switches (6 Nov 2026, Aliza Javed)
### Nov 9 frozen-appearance verification follow-up (Fiza, approved plan)
- Added Estimate copy to Quick Wins, denial findings, money-map/owner amounts, recovery totals/actions and shared printable report; shortened marker copy only and supplied fully separated Today / 90-day / six-month targets in existing text. Restored the appeal status-entry grid to its original three columns, without restoring manual recovered-amount entry. Existing classes/styles unchanged except that requested restoration.
- Win rates screen and approval dialog now explicitly warn: Global — applies to all practices' future estimates. Confirm before approving. Per-org application requires a locked engine change; current approval updates the shared denials.overturn_rate setting and affects ALL practices' future estimates. No rate approved and no switches changed.
- Full whole-feature diff a858dc7 through this follow-up has zero tailwind config, theme/global CSS or shared UI changes. Synthetic 49/74/85+ targets inspected at 390/1024/1440 in light/dark/system; actual PDF scorecard and owner-note pages visually inspected. This is isolated synthetic rendering, not authenticated Summit/remit acceptance or WCAG certification.
- Full suites: 580 Vitest + 6 Bun = 586 passed, 9 skipped, 0 failed. Preview build OK. tools/ci_golden_engine.ts, tests/sql/role_isolation_matrix.sql and supabase-source/tests/rls_test.sql NOT RUN: disposable/staging-only harnesses cannot safely be retargeted to shared Summit using rollback. Golden ingestion includes separate Auth/Storage/API commits and globally opens uploads; matrix probes broad shared objects. November 4 rollback evidence was disposable reference fixtures, not live golden/RLS execution.
- Available managed reads still show latest Summit run 0f97dcc0 (Nov 6, published $22,357.90); no Nov 9 audit is visible. Historical baseline a23b2346 version 7 published Nov 4 12:16:06 UTC at $22,403.40 (not the supplied 16:14 timestamp). New-run full golden comparison, publication/hold explanation and one Claude summary await its page link/run ID and correct access. Do not substitute the older run. No database writes/migrations, audit start, summary generation, switches or publication in this follow-up.
- Files and test inventory: docs/REPORT_VERIFICATION_2026-11-09.md.

Admin Control Center feature switches (feature_flags table) unless noted:
- `free_report_trim` — Free practices see only the summary report. **On** (all practices, from 6 Nov 2026 after publish).
- `repeat_free_audit_check` — NPI/Tax ID repeat free audit check. **Off** (no row = off) until tested in Upload Lab TEST.
- `summit_demo` — Summit Test-only demo monitoring/recovery. On (allow-list only).
- `status_page` — public status page. Off.
- `uploads.accept_real` (engine setting, not a feature switch) — real practices may upload. Off (soft launch); Test practices unaffected.
- Plan features and limits — admin "Plans & limits" page (step-up + reason, logged).
- Upload and recovery limits per practice — admin practice page cards (logged).
- Chart review AI check and back-off — no switch; always on (pauses itself while the AI check fails).

## Standing approval rules (9 Nov 2026, Fiza)
### PRD 7.5 automatic feeds (9 Nov, approved plan; partial implementation)
- Reuse existing connections/sync_runs/connection_files and Settings/Admin Connections, not a second framework. Fiza selected an existing SFTP test server. Current connector-drop is private object storage, not verified SFTP; do not relabel old receipts or claim automatic SFTP acceptance.
- Approved code-only drop adapter checks now enforce exact org-folder boundaries, no traversal/encoded/backslash/control paths, exact child-file path and existing 50 MiB cap before byte-buffer allocation. Full suites: 598 Vitest + 6 Bun + 6 Python = 610 passed, 9 skipped, 0 failed; preview build OK. No external SFTP calls, database writes/migrations, credential entry, switch changes, UI/theme changes or publish.
- Real SFTP is blocked on separately hosted bridge approval: no verified Worker-compatible SFTP library found; Node ssh2/ssh2-sftp-client compatibility issues documented. Bridge must pin host keys, use read-only per-org credentials, bound transfers and authorize requests. No hosting deployed/cost incurred. Durable queue and same-upload server registration updates require full proposed SQL and fresh backup/separate go; nothing applied. Staging/DB/golden/RLS acceptance NOT RUN. Clearinghouse API contract/enrollment and FHIR partner registration remain prerequisites. Evidence: docs/CONNECTOR_ACCEPTANCE.md.
### PRD 16.3 CI hardening (9 Nov, approved)
- Reused existing PR workflow, disposable SQL/golden runner and staging E2E/AI tools; strict exit+marker failures, per-file artifacts, local RLS known-leak negative control and shared golden comparator/output-mismatch control added. No engine SQL, audit math, existing RLS, fixture, pages or appearance changes; no migrations/switches/publish.
- Local suites: 592 Vitest + 6 Bun + 6 Python = 604 passed, 9 skipped, 0 failed; shell syntax and preview build OK. DB/negative-control execution blocked by absent Docker; staging/actual AI blocked by isolated deployment, private verification inbox/cleanup adapter, QA fixtures and GitHub configuration. No external test calls performed. Acceptance is NOT complete until GitHub evidence and branch protection are verified. Exact inventory and private staging contracts: docs/CI_ACCEPTANCE.md.
- Start every task with a short plan naming tables, pages and tests; wait for "go" before implementation.
- Main is allowed while uploads.accept_real is OFF. If ON, stop and tell Fiza database changes require drafts and GitHub checks. Read-only check on 9 Nov returned false; recheck for each task.
- Before every database change: ask Fiza to take a backup, wait for "backup done", show the full SQL, then wait for "go". No execution before both approvals.
- Audit engine SQL, all 13 checks, audit math, existing RLS and Summit golden 130 lines / $861.02 are locked.
- New features require a default-OFF Product switch and Plans & limits enforcement. New tables require deny-by-default access and role_isolation_matrix.sql coverage.
- Dollars come from rules/data, never AI. No patient data to AI, logs, emails or Zoho. Heavy work uses the existing queue; preserve the design system, three themes and phone width.
- Run the full test suite at task completion and report pass/fail; if anything fails, stop and tell Fiza.
- Never publish; Fiza publishes. These rules supersede earlier conflicting approval/publication instructions.

## Claude repair verification (9 Nov 2026)
- ANTHROPIC_API_KEY was confirmed set in the secrets vault; the replacement form was cancelled. No credential values inspected or disclosed. No Anthropic requests, review starts or queue resumes performed.
- Admin > AI prompts has an authenticated, fresh-authenticator Test connection action using the existing fixed ping preflight. New Product flag ai_connection_test defaults OFF when absent; no flag row was inserted or enabled. Admin results use fixed plain-language errors; audit action/result records cannot clear the run-specific preflight, back-off or one-hour health gate.
- De-identification/disclosure checks, number verification, 1/5/15/60-minute back-off, single admin alert, empty-queue no-call rule, plan enforcement and existing database policies/engine SQL remain unchanged. No tables, schema changes or migrations.
- Synthetic focused tests 42 passed. Full suite: 575 Vitest + 6 Bun = 581 passed, 9 skipped, 0 failed. Five database golden checks and four other database-dependent tests skipped; actual golden engine result and SQL isolation matrix not executed here.
- Synthetic intercepted browser check at /admin/prompts verified code confirmation and OK result at 390/1024/1440 in light/dark/system, no horizontal overflow. This does not verify a real authenticated backend session or Anthropic delivery. Preview compilation OK. Nothing published.
