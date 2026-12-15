# Roadmap: Zero-Error Readiness for New Test Accounts

## 15 Dec: cPanel connection
- [x] Root .cpanel.yml and tested runtime-only deploy script; chosen $HOME/apps/revcontrol outside public_html.
- [ ] Waiting on Irfan: register the Node22 app/domain in cPanel and deploy HEAD; actual host acceptance not available here.

## 15 Dec: retention and real-practice gates
- [x] Prepare 0194 retention run file with journal, default-off switch, safe persisted storage retry and admin controls. Do not apply.
- [x] Prepare separate 0195 gate-opening run file with guarded undo; leave free trimming and real uploads unchanged. Do not apply.
- [x] Synthetic SQL/journal/undo acceptance and desktop/phone controls passed; Vitest 1799 pass/15 skip, Bun 7 pass/5 skip, Python 14 pass; production build passed. Both manual run files delivered.
- [ ] Waiting on Fiza: own 12-month dermatology pack and manual migration application; no load-test script or publishing.

## 11 Dec: move to this project and the RevControl database (nqybanhbkwngworihnfb)
- [x] Connection files point to the connected project; new ref added to every forbidden test-target list with tests; four logo pointers re-uploaded to this project.
- [ ] Waiting on Fiza: new public address (VITE_APP_BASE_URL, sitemap, robots), missing secrets (Turnstile, email, APP_BASE_URL, PHI_KEY_ID), approval and values for the database cron target. No SQL, secrets, managed email or publish until then.

## 11 Dec: Overview v1 report fixes (Cedar Grove TEST)
- [x] UI/PDF fixes: RevControl sign-off and Claims recovery title, 90-day DAR caption, hide $0 write-off, E/M "Not enough data" when unbenchmarked, single "What was checked" criteria table.
- [x] Migration 0193 prepared (`docs/0193_overview_ar_and_em_match.sql` + `docs/0193_OVERVIEW_AR_AND_EM_MATCH_RUN.sql`, not applied).
- [ ] Waiting on Fiza: run 0193 in the Supabase SQL editor, then run a new Cedar Grove audit to confirm live A/R ($26,740 / 40.7 days / $0 write-off) and Family medicine E/M comparison.

## 10 Dec: system-wide desktop and phone alignment
- [x] Apply shared portal heading/action grids, intact table values and badges, middle-aligned cells, mobile navigation grid and constrained content widths; preserve data, settings, public homepage and print.
- [x] Verified 30 synthetic staff/practice views at 390/1024/1440 light/dark plus six drawer/expanded-sidebar checks; scalar dates/names stay intact, tables scroll internally, invite input and role selection work. Full Vitest 1,745 passed/14 skipped; automatic preview build OK. No hosted writes or publication; unvisited screens and genuine account acceptance remain unverified.

## 8 Dec: approved manual Fly.io hosting (revcontrol, iad)
- [x] Added Node 22 Docker image with Bun 1.4.5, public-only build arguments, non-root runtime and two always-on Fly machines; Lovable preview unchanged. Config dependency already pinned exactly to 2.28.0.
- [x] Added dependency-free `/api/public/live` for Fly checks; retained `/api/public/health` for monitoring. Actual signed-out GET returned 200 with `{"ok":true}`; preview `/` returned SSR HTML.
- [x] Both Cloud Turnstile keys set, APP_ENV unset; missing-key refusal applies only to exactly `production`. Tests cover missing secret/site key, other environments, previews and token verification.
- [x] Documented manual laptop deployment and every raw-fetch service-key Bearer header, distinguishing local dispatch, real app HTTPS and excluded legacy functions. No settings, database, migrations, math, report changes or publication.
- [x] Full Vitest: 230 files, 1,740 passed/14 skipped; 22 focused checks passed; automatic preview build OK.
- [ ] Docker/Node image and new-project authenticated acceptance require Fiza's Fly/laptop build because Docker is unavailable here; no deployment was run.

## 7 Dec: approved scheduler migration and dependency security fixes
- [x] Applied approved 0191 with `cron_config.base_url`, `enabled`, MD5 guard and unchanged function privileges; mirror SHA-256 `f9bc0a98…` matches; URL/current enabled state, seven schedules and ACL verified.
- [x] Patched `cross-spawn` 7.1.2, `dompurify` 3.5.0 and `ws` 8.23.1 within existing consumer ranges; SheetJS pin unchanged. High/critical audit and production dependency scan are clean.
- [x] Network-isolated checks passed: Vitest 227 files/1,724 passed/14 skipped; Bun 6 passed/5 skipped; Python 13 passed; TypeScript check and automatic preview builds pass. Remaining lower-severity `minimatch` needs a major upgrade; `esbuild` and `katex` fixed versions are outside existing consumer ranges.

## 7 Dec: GitHub Actions failure on latest commits
- [x] Fiza confirmed `Security checks / bun-audit` and `Offline tests / Full offline test suite` are red on `3fea94d` and `4a222ec`; local frozen install and Type check pass.
- [x] Reproduced `bun-audit`: 1 critical and 4 high advisories in `cross-spawn@7.0.6`, `dompurify@3.4.17` and `ws@8.21.1`. Neither named commit changed dependency files, so no dependency fix was made.
- [x] Network-isolated offline reproduction passed: Vitest 227 files/1,724 passed/14 skipped; Bun 6 passed/5 skipped; Python 13 passed. No code-caused offline failure reproduced.
- [ ] Hosted-specific offline diagnosis waits for the actual red error text (the supplied reply contained placeholders); both available GitHub connections return 404 for the private repository.

## 2 Dec: Workflow questionnaire multi-select (Q1, Q3, Q5)
- [x] Reviewed all 16 questions; enabled multi-select with exclusive `none` on Q1, Q3 and Q5, kept 13 single-select, preserved scalar loading/serialization and strongest-option (MIN risk points) scoring.
- [x] Prepared proposed migration + undo SQL in `docs/WORKFLOW_MULTISELECT_PROPOSED_0188.sql` and verified all assertions + undo in isolated temporary PostgreSQL (nothing applied to live DB).
- [x] Six synthetic Playwright checks (390/1024/1440 light & dark) and Az golden tests passed; no publish.
- [ ] Apply proposed `0188` SQL after Fiza's backup and explicit "go"; genuine hosted multi-select save/re-audit verification awaits apply.

## 2 Dec: Appeals small fixes
- [x] Readable categories, CIGNA and word-only payer wrapping; Free zero-letter message; shared US phone validation and inline rejection, no SQL/math changes.
- [x] Full Vitest 1,702 passed/14 skipped/0 failed; Az golden9/9 + single-source3/3; six synthetic390/1024/1440light/dark Preview checks passed, invalid phone blocks download and valid +1 unlocks it. BuildOK; no publish or hosted writes.

## 2 Dec: Payer deadlines dropdowns
- [x] Diagnose captured successful practice reads and published blank selection prompts; repair placeholders, accessible names, empty/error retry states, preserve Test gate and step-up save.
- [x] Verify practice selection, all seven requested payer names, switching/clearing, refusal/retry and authenticator save: eight synthetic screen/theme cases passed via byte-identical /tmp script; full Vitest1689pass14skip0fail, Azgolden9/9, buildOK. Shared empty-option fix also covers Adjustments filters/Support Unassigned; docs/PAYER_DEADLINES_RESULT.md records scope and limitations.
- [ ] Genuine published-account verification waits for Fiza after publication; do not publish or save live deadlines here.

## 2 Dec: Appeals workbench consistency
- [x] Fixed screenshot button wrapping at shared CSS source and kept Appeals statuses intact; eight synthetic light/dark layouts390/942/1024/1440 pass with no hosted writes/publication. Genuine Fiza session remains unverified.
- [x] CO-27 coverage review only; correct CARC 11/4 labels on desktop/mobile/CSV; estimate labelled as workbench cohort, not report parity. No financial/SQL changes.
- [x] Full Vitest 1,689 passed/14 skipped; Az golden 9 and single-source 3 passed. Synthetic Preview 6 light/dark cases at390/1024/1440, no writes/runtime errors. No publish; genuine Az session readback remains for Fiza.

## 2 Dec09:40UTC: approved 0186 v2 and all eight code changes
- [x] Apply reviewed 0186 v2 and mirror — 2Dec09:57UTC conditional approval: confirmed UPDATE-only plan guard and plan-independent legacy BAA; removed both fixture UPDATEs, changed only fixture INSERT Free→Complete. Single retry succeeded as 0187_eight_test_workflows_0186_v2.sql; approved block and mirror byte-identical, compatibility/ACL probes passed, audit #8620, zero fixture leftovers, uploads OFF. No undo/guard bypass/publish.
- [x] Built all eight approved code items, including Test roster signing and admin payer deadlines. Real flows, engines/math and old BAA/PDF evidence preserved.
- [x] Full offline acceptance: Vitest225files1686pass14skip0fail; Bun6pass5skip; Python13pass; Azgolden9+single-source3 separately pass; synthetic browser12cases390/1024/1440lightdark.
- [ ] Scoped live rollback-only RPC execution BLOCKED: available query/DML tools cannot run DO/role-switch transactions; sandbox connection is read-restricted. Read-only live ACL16functions/RLS/FORCE checks passed. No fixture writes, migration or permission bypass used; full disposable matrix still unavailable.
- [x] Post-apply existing offline regression suite: 222 files, 1,643 passed/14 skipped/0 failed; Az golden 9 passed, golden single-source 3 passed. These are not acceptance of the eight unbuilt code changes. Isolated role matrix remains blocked: TEST_DATABASE_URL absent.
- [x] Provided per-item Preview checklist and actual results in docs/0186_CODE_BUILD_RESULT.md; genuine hosted Preview persistence/roster/PDF acceptance awaits Fiza. No publication.

## Az Family Health Preview report, 1 Dec16:29UTC
- [x] Diagnosed: Free redaction removes existing A/R/supplemental/workflow/narrative; Data reviewed/no-response snapshots were never saved; six-item compliance truncation and tied provider slices hid evidence. Engines/$0/$12,747.33 unchanged.
- [x] Presentation fixes: grouped zero-dollar CO-11/NCCI, full paged compliance, exact A/R cents, explicit empty Appendix B, saved appendix support, paid-plan labels and duplicate/busy refusal wording.
- [x] Full proposed 0187/access/snapshot/undo block shown for review; no hosted SQL applied. Isolated v2-derived numeric snapshot/date/34/$7,290/version-reuse/real-org proofs passed and rolled back.
- [x] Hash-sealed v2 ZIP + both original workbooks + corrected A/R/README; production parser/payment/denial writer offline golden passes. Existing offline CI includes the new tests.
- [x] Client/admin synthetic UI eight cases at390/1024/1440 light/dark; latest PDF/full suite1,632pass14skip; Bun6pass5skip; preview buildOK. Not genuine hosted/session acceptance.
- [x] 0186/eight requests held; no publication.
- [ ] Apply proposed0187 Test-only full report/appendix access and future per-run snapshots — waits for fresh backup + explicit SQL go; preserve real Free restrictions.
- [ ] Start and read back new genuine Preview audit after approved SQL — blocked by unapplied SQL and minted-session guard; Fiza's normal session required.
- [x] Use Synthetic_PreRun_Ready_v2.zip, not obsolete v1 ($46,011.90); all revised v2 source targets pass.
- [x] Approved later submission/DOS rule +30days/45Medicaid, rejected-open separate; actual local/read-only34/$7,290+11 verified. No engine date change.

- [x] Precheck: verified `uploads.accept_real = false`, read `docs/PROJECT_RECORD.md`
- [x] Item 2: Code vs database drift audit (221 RPCs / 90 tables checked; fixed unconditional `summary_prompt_tests` read in `Prompts.tsx`)
- [x] Item 3: `upload_checklist` & QA RPCs `RPC_UNCODED` diagnosed (status 0 browser disconnect/poll; 0 HTTP 4xx/5xx in edge logs) — added hidden-tab pause/suppression, checklist transient retry, and SQL `qa_due_at(NULL)` guard
- [x] Item 4: Test-org-only synthetic NPI (check-digit valid) + Tax ID (00/99 prefix) + NPPES skip & "Not checked (test)" display
- [x] Item 5 + 8: Auto-detect payers from X12 835 (`N1*PR`, `REF*2U`, `CLP06`), 837P (`NM1*PR`, `SBR09`) & spreadsheets; auto-confirm only on exact payer ID or single alias, else "Please confirm"; Detected Payers table & removed manual Add payer entry
- [x] Item 9: "Add all detected providers" button (click-only, never automatic; unknown providers remain an audit finding)
- [x] Item 10: Your files — group mixed ZIP members by their own type (`837P`, `835`, `A/R aging`, `Denials`, etc.) instead of `Other`, and show ZIP row status from its members (e.g. `11 failed`)
- [x] Item 6: End-to-end walkthrough audit across signup/invite/MFA/login, Test org setup, onboarding/BAA, uploads (added XML guard), 16-question questionnaire, audit/held/release, report/PDF, appeals edit, support tickets, emails, and cross-org access
- [x] Tests (215/215 files, 1,563 passed / 14 skipped), build OK, Playwright 6/6 viewports (390/1024/1440 light & dark) passed
- [x] Apply consolidated SQL migration 0183 (approved and verified previously)
- [x] Apply approved 0184 with Medicare Advantage name precedence and Humana excluded from commercial names; preserve set_payer_type
- [x] Mirror 0184, add payer inference SQL regressions and owner/admin isolation probes; postcheck: uploads OFF, known types 100%, paid $102,189.95, Summit types unchanged, audit chain valid
- [x] Full offline suite: 216 files passed, 1,569 tests passed/14 skipped/0 failed; SQL fixture 21 checks passed; preview build OK; ready for Fiza to Publish with genuine browser/matrix acceptance unverified
- [x] Publish verified 0184 preview changes — scheduled by explicit approval; domain returned HTTP 200 (deployed commit parity not independently verified)

## Item 3: Test-only rejection and patient A/R reporting
- [x] Preview: 999/277CA and Rejection report ingestion, supplied spreadsheet headers, ignored Patient Name, rejection/patient-aging templates and proposed optional checklist entries
- [x] Preview and proposed SQL: rejection rate, top reasons, average resolution days and open/fixed-late rejections after 48 hours; 999 transaction counts separate, unavailable rate without denominator evidence
- [x] Preview and proposed SQL: patient aging, percentages over 90/120 days and identity-withheld top balances
- [x] Audit criteria in web/print; existing checks/math/Summit golden unchanged, no saved reports rewritten, supplemental figures appended after AI narration
- [x] Applied exact 0185 v2 after Fiza's 15:32UTC backup/go; mirrored exactly, undo not run, real organizations OFF
- [x] Combined apply/undo SQL reviewed; approved v2 applied later, undo never executed
- [x] Full Vitest: 217 files/1,586 passed/14 skipped/0 failed; disposable SQL 15 checks; synthetic browser 7 cases at 390/1024/1440 light/dark; build OK
- [ ] Publish Item 3 — blocked until Fiza's genuine Preview audit persists matching results; no publication authorized

## 1 Dec 15:23 UTC: revision and read-only review
- [x] Revised 0185 v2: private no-auth helper, cascading org FKs, FK-unlink cleanup guard, flag upsert and accepted_at timing fallback; no live SQL applied
- [x] Fresh live definitions captured; original registration/checklist bodies verified identical outside reviewed additions; uploads OFF, Az Family Health is_test true, UI uses server RPC
- [x] Eight requests reviewed without application changes; proposed 0186 needs listed separately
- [x] Existing focused tests: 76 passed/0 failed/0 skipped; preview build OK; full suite not rerun
- [x] Implemented approved parser rules and supplemental-only HMAC; existing claim hashes unchanged
- [x] Local masked spreadsheet aggregates match all targets, including 69 distinct claims and 27 Source=999 claim rows; live denominator 1,147 confirmed
- [ ] Verify exact spreadsheet ingestion/report through the app — parser build finished; waiting for Fiza's genuine Preview run
- [x] Disposable SQL available via setpriv; 21 v2 assertions + 11 exact target assertions passed, rolled back; no live fallback
- [x] Read supplied Rejections_Report_ABC_masked.xlsx locally without importing records; all aggregate expected targets verified

## 1 Dec 15:32 UTC: approved 0185 v2 build
- [x] Exact approved 0185 v2 applied, mirrored and postchecked; undo never run
- [x] Implemented allowed codes, explicit categories, fixed status and accepted_at
- [x] PHI_SALT present; supplemental HMAC, credit warning, duplicate sums and disabled inputs verified
- [x] Full Vitest 1,608pass/14skip/0fail;32 isolated SQL checks;7 synthetic browser cases;13 checks/math/Summit unchanged; hosted role matrix unrun
- [ ] Preview Az Family Health upload and new audit: verify actual requested metrics/categories through persisted report
- [x] 0186/eight requests held for Sir Tauseef; no publication
- [ ] Fiza will run the genuine Preview upload/new audit; read back persisted aggregate results when available

## Report crash fix, 1 Dec15:47UTC
- [x] Reproduced Free report SeverityBadge.charAt crash; fixed shared badge/PDF cap and safe arrays without SQL
- [x] Scrubbed real console error/short ID/Retry verified; no sample substitution
- [x] Harborlight62,839=13512+30439+18888, exact approach wording and nonwrapping Patient/CPT/Status
- [x] Actual full/Free payload regression and PDFs;9 synthetic browsercases;full219files1614pass14skip0fail;buildOK;no publish/DB changes

## Uploaded report fixes, 1 Dec15:52UTC
- [x] View sample report label; human denial labels, CPT/status no-wrap, CIGNA presentation
- [x] Data reviewed display reads saved totals only; current1147/2022/252315/102189.95/139=110+29 confirmed read-only
- [ ] Persist missing Data reviewed snapshot counts and expose authorized Free totals — blocked by reviewed SQL/go; old saved/Free reports correctly say Not available
- [x] Read-only rate diagnosis: no fee_schedules rows;137.61/135.61 from national2026locality00, not verifiedAZ
- [ ] Date/locality/setting-safe fee precedence and0underpaid acceptance — blocked by missing imported fee rows/verified Arizona rates and SQL review/go; no engine change/rerun
- [ ] All-payer30day/Medicaid45day no-response + reject-open separation — blocked by new SQL approval; current125unmatched/$26685 includes recent/rejected claims, not claimed as overdue34/$7290

## Sir Tauseef's eight requests, 1 Dec16:06UTC — review only
- [x] Prepared complete 0186 review proposal, commented non-destructive undo, eight-part code scope and role-isolation/acceptance plan; 92 statements/functions syntax-checked only, no application/build
- [ ] Apply/build eight requests — blocked pending Fiza's separate backup and SQL/code go after review
- [x] Revised 0186 v2 for seven 16:19UTC corrections; isolated non-superuser BYPASSRLS reversal INSERT/UPSERT/readback and three compatibility rollbacks passed;97statements/18functions syntax-checked; hosted application not authorized

## 7 Dec: full saved-report Overview v1
- [x] Built the uploaded sample's full report structure in the existing REVLENS theme, with saved Az `overview_v1` figures only and no fabricated trends or unavailable metrics.
- [x] Added masked, permission-checked metric claim detail with payer/DOS filters, paging and masked CSV; kept older-report and real-Free fallbacks.
- [x] Added the same saved Overview figures to browser print/PDF input while preserving all existing report sections, engine math and Summit golden.
- [x] 36/36 Az metric parity, 1,712 Vitest passed/14 skipped, both Az goldens, six synthetic 390/1024/1440 light/dark browser checks and 40-page PDF render passed; uploads OFF, no SQL or publication. Hosted Preview PDF/authenticated access not exercised.

## 7 Dec: portability to own Supabase + BAA host (defaults unchanged on Lovable Cloud)
- [x] Email portability: `EMAIL_PROVIDER=paubox` uses `PAUBOX_API_KEY` without `LOVABLE_API_KEY`; managed stays default
- [x] Zoho portability: `ZOHO_MODE=direct` uses direct OAuth refresh + `/crm/v6`; connector gateway stays default
- [x] Tracking/monitoring switch: `VITE_APP_TRACKING_ON_APP=false` and `TRACKING_ON_APP=false` disable Sentry browser relays on app/auth pages and stop daily-jobs Meta CAPI/GA4 server conversions; verified Sentry scrubs bodies/PHI
- [x] Portability docs (`docs/PORTABILITY.md`, `docs/ENVIRONMENTS.md`, `AGENTS.md`): masked password migration command + session pooler fallback, risky-migration inventory, `cron_config.enabled = false` step, auth settings inventory
- [x] Migration 0191 applied after Fiza's backup/go; postchecks, byte-identical mirror and final downloadable file completed in the approved scheduler section above.

## Fresh-database bootstrap (Option B) — 2026-12-07
- [x] Steps 1–2: bootstrap files, verify.sql, expected_verify.txt, README (Windows commands), classification
- [ ] 0192 (7 schedules, idempotent): waits on backup + go
- [ ] Fiza: run bootstrap + verify on new project; confirm the 3 inferred schedule commands (verify section 9)

## 7 Dec: production move to own Supabase with signed BAA
- [x] Fiza confirmed the new project exists and its BAA is complete.
- [x] Fiza selected clean production: schema, configuration and reference data only; no existing users, practices, reports or synthetic/test records.
- [ ] Fiza runs the existing bootstrap/runbook locally without sharing production credentials; configure auth, storage, host environment and reference data.
- [ ] Complete synthetic-only schema/RLS/security acceptance before any cutover; keep Cloud unchanged and do not publish without separate approval.

## Clean start chosen (2026-12-07); full-copy plan cancelled

## Easier onboarding (approved 11 Dec 2026)
- [x] Re-checked with service access: 3 orgs / 2 providers / 1 location, no duplicate active practice+NPI; 0192 preflight stops if any appear
- [x] 0192 SQL written (docs/0192_ONBOARDING_EASIER_RUN.sql), not applied
- [ ] Fiza runs 0192 in the SQL editor and confirms; then add drizzle/migrations/0192 + journal entry to the repo (agent cannot write that folder) and regenerate types
- [x] Part 1 NPI lookup, Part 2 location prefill, Part 4 BAA prefill (BAA checkbox wording kept; "I'll add staff later" on staff card only)
- [x] Part 3 skip providers, Part 5 providers from 837 (fall back safely until 0192 applied)
- [x] Full offline suites and production build passed 15 Dec; genuine hosted acceptance still waits on the listed manual setup.

## Email through Microsoft 365 (approved 14 Dec 2026)
- [x] Graph sender (EMAIL_PROVIDER=microsoft), sign-in email hook endpoint, health provider name, tests
- [ ] Fiza: Entra app (Mail.Send + admin consent), enter MS_TENANT_ID, MS_CLIENT_ID, MS_CLIENT_SECRET, MS_SENDER_ADDRESS, SEND_EMAIL_HOOK_SECRET, EMAIL_PROVIDER
- [ ] Fiza: publish, then enable the Supabase Send Email hook; send one real test of each sign-in email

## 15 Dec: LEIE first load and plan-limit message
- [x] 0196 run file: leie_activate first load against recorded count (do not apply)
- [x] 0197 run file: plan_usage_guard message states needed vs left (do not apply)
- [x] Reference data shows the database's real LEIE refusal reason
- [x] SQL tests on disposable DB, full suite, build, counts

## Tier 2 finding rules (approved 15 Dec 16:40 UTC, run file only, nothing applied)
- [x] 0198 run file: provider-only signature finding, dollars once per claim line, modifier 51 info/$0, unsigned-note fix text, undo block
- [x] Worker: deterministic provider signature check saved on every AI review row
- [x] One-time re-review of Willow Creek open visits, delivered separately, to run only after 0198 is applied and the app is published
- [x] Tests (SQL on disposable database, signature rule), full suite and build counts
