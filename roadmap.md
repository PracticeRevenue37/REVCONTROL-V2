# Requested code-only changes

## Upload defects — 30 November 12:29 UTC
- [x] Start each file's ten-minute deadline at actual processing, never upload/queue waiting; revised apply/postcheck/undo and ten synthetic regressions. Full Vitest 206 files, 1,457 passed/14 skipped; build OK. No apply or publish.
- [x] Showed the exact upload_fail_overdue body and verified queued/re-queued payment files with NULL processing_started_at cannot expire; baseline guards and exact undo cover all replaced functions.
- [x] 12:51 revised proposal/code: three practices in parallel/one file per practice, statement wakes, overdue baseline guard, final-charge payment replay, exact undo hashes and synthetic timings; full Vitest 1,450 passed/14 skipped. No apply or publish.
- [ ] Isolated PostgreSQL concurrency/trigger/undo acceptance blocked: local setup lacked a non-root service account; stopped without database initialization or live fallback. Hosted per-file/100-file completion timing remains unmeasured.
- [x] 12:41 follow-up: database unchanged; full apply/postcheck/undo scripts prepared for chat review, with seven additional queue-only HTTP/security regressions. Final Vitest 204 files, 1,444 passed/14 skipped/0 failed. SQL activation remains deferred to a separately authorized coordinated publish.
- [x] Prepared extraction-first ZIP processing and a one-file background worker; synthetic 225 KiB/85-member regression passes with no inline child parsing.
- [ ] Activate the reviewed background queue: blocked on fresh backup + SQL go, worker destination verification and isolated database acceptance. Existing ZIP behavior remains until installation.
- [x] Recognize the requested CSV headers and preserve four diagnosis columns and numbered modifiers.
- [x] Read validated XLSX workbooks as Excel, including inside ZIPs; reject damaged/active containers.
- [x] Final full Vitest: 203 files, 1,437 passed/14 skipped/0 failed; Bun parser/server-boundary tests 6 passed; preview build OK. Uploads OFF, no database changes or publish; genuine upload/SQL acceptance not exercised.

## BAA 2026-11-30 rollout — 30 November
- [x] Applied approved migration 0175 unchanged after backup/go confirmation; mirrored it byte-for-byte.
- [x] Switched signing, connector gates and current-version synthetic fixtures to 2026-11-30; retained immutable 2026-11-10 text and rows.
- [x] Added the previous-signer re-signing banner and service-role isolation assertion.
- [x] Read-only fingerprints unchanged; full Vitest 1,427 passed/14 skipped; six synthetic viewport/theme browser checks passed. No publish or live signing performed.

## Appeal download without linked provider — 24 November
- [x] Reproduced five failures and fixed shared individual-NPI validation; synthetic PDF/ZIP handler tests now pass without linked provider, preserve download logging/non-persistence, and still reject group NPI and missing identity.
- [x] Full Vitest suite: 1,385 passed, 14 skipped, zero failed; preview build OK. No SQL, real data or publishing; genuine signed-in browser download remains unverified.
- [x] Follow-up flow sweep: read both Appeals routes, desktop/mobile and single/bulk actions, correspondence modal, all five templates and authorization variants, API routing, shared PDF/ZIP handling, live appeal_workbench/appeal_letter_source/appeal_start/appeal_save_letter/appeal_status_export/appeal_due_reminders definitions, CSV formatter and daily reminder/email paths. No other linked-provider requirement found; no further behavior changes needed. Reran seven appeal test files: 104 passed/0 failed. Settled records, permissions, settings and examples untouched; genuine signed-in browser download remains unverified.

## Full end-to-end system test — 23 November 14:42 UTC
- [x] Verified real uploads OFF, Summit TEST untouched, all public tables have RLS, audit_log hash chain intact (2,975 rows / 0 broken links), and zero forbidden admin actions clicked.
- [x] Ran full offline suites (Vitest, Bun, Python), 108 public Playwright checks (390/1024/1440 light/dark), 354 signed-in synthetic multi-role Playwright checks (practice_owner, practice_member, coder, admin), 24 cross-role URL-blocking checks, live revcontrolai.com login check, and 3 direct Anthropic Audit Guide questions.
- [x] Generated and parser-verified synthetic QA tester 837P, 835, and A/R aging files (saved to Files for upload testing; QA tester has 0 assigned practice users in live DB, and minted preview sessions cannot satisfy app session checks).
- [x] Fixed clear display/text/layout bugs only (Contracts comma formatting + empty states, RecoveryLimitsCard/UploadLimitsCard currency/loading/390px layout, Orgs $0/status/specialty fallbacks, PlanSettings loading/error, ProductOperations empty state, SupportDesk filtered empty wording, QaReview horizontal scroll wrapper, Dashboard chart $ axis, Report print title restoration, ProviderDuplicates/RepeatAudits sanitized error text). No SQL, RLS, audit math, keys, settings, or feature flags changed; nothing published.
- [ ] Real signed-in end-to-end click-through (live Turnstile login, 2FA, QA tester practice owner upload/audit/publish/PDF, real email inbox verification) awaits Fiza's manual checklist.

## Seven approved code-only fixes, pyc cleanup & live DB recheck — 23 November 15:35 UTC
- [x] Applied all 7 approved code-only fixes (contracts UI, auth/profile, Audit Guide follow-up history & role gate, plan/OpenAPI copy, email reliability + legacy send-email removal, Orgs 48h report delivery timing, Trends plain-language errors).
- [x] Fiza confirmed Option A (keep scrubber uploads practice-only; Option B SQL retained unapplied in `docs/reviews/2026-11-23-scrubber-upload/`).
- [x] Removed committed `__pycache__/*.pyc` files from git (`.gitignore` is platform-managed and cannot be edited by tools; flagged for Fiza).
- [x] Prepared guarded unapplied SQL proposal for `runs_email_sample` (`docs/reviews/2026-11-23-sample-ready-trigger/`).
- [x] Rechecked 3 older pending items on live and updated `docs/PROJECT_RECORD.md`: `monitoring_monthly_tick` (CLOSED) and `admin_alert_v2` (CLOSED); `appeals.denial_id` FK is still `ON DELETE CASCADE` on live (STILL PENDING).
- [x] Verified Claim scrubber coder upload bug (Item 4) diagnosed & code-only fixed in `6050b4af`, with Option B SQL proposed only.

## Live Claim scrubber coder upload bug — 23 November 15:22 UTC
- [x] Diagnosed live `revcontrolai.com` coder upload failure: `start_upload_batch` failed with PostgreSQL `P0001` (`Only practice users can upload files`, `org_id = Internal team`, rows 348/349 in `server_errors`), plus secondary blocks at `uploads_insert` storage policy and `register_scrub_file` -> `register_file`. Verified `summit-test-scrubber-10-claims.837` (including `ISA15=T`) passes `inspectUpload` (`837P`) and `parseDrafts` (10 claims, 13 lines).
- [x] Verified live `revcontrolai.com` serves commit `77ee9c74` (which already contains `$0.00` via `usdCents` in `/assets/ClaimScrubber-cUpr4Lmh.js`; older `"0.00"` indicates stale browser tab/cache before `77ee9c74` went live).
- [x] Code-only fix: hide broken upload button for non-practice roles in `ClaimScrubber.tsx` with clear guidance and allowlist fixed plain-language upload refusals in `src/lib/api.ts`; added unit tests.
- [ ] Optional Option B SQL proposal saved under `docs/reviews/2026-11-23-scrubber-upload/` (NOT applied) if Fiza chooses to allow assigned coders/admins to upload pre-submission claims.

## Approved Trends read-path SQL — 23 November 14:31 UTC
- [x] Applied0174 exact approved function/guards with tool-managed transaction; backup confirmed by Fiza, UNDO retained. Baseline b2294f9d475f8dcd2ca87dea4ad61814, uploadsOFF, ACL postgres/service_role only, Summit45metrics/0alerts.
- [x] Exact POSTCHECK.sql passed read-only/rolled-back; independent hash aea14acb218812973cb984219245884f, EXECUTE ACL unchanged postgres/service_role only, Summit45metrics/0alerts unchanged; applied migration mirrored byte-identically. No publish or historical visibility bypass.

## Scrubber money, downloadable demo and read-only coder queue — 23 November 14:26 UTC
- [x] Confirm real uploads OFF; format the existing scrubber estimate using the shared cents formatter, without calculation changes.
- [x] Create and locally parse a ten-claim synthetic Summit TEST 837P download; no upload/golden changes. Separate notes explain missing modifier25/NCCI, diagnosis, duplicate and reference-dependent units; fictional payer/provider mapping blockers disclosed.
- [x] Read-only: one active coder assignment;20 encounters qa_complete/complete,0 eligible queue encounters,0 open encounter-linked findings (343 open audit findings are not coder queue work). Dropdown derives queued rows only, not assigned practices; no QA changes.
- [x]24 focused regressions pass; full Vitest1363passed14skipped0failed;6 synthetic owner currency layouts390/1024/1440 light/dark pass with no overflow/page errors. BuildOK. Genuine coder HTTP/upload/SQL evaluation not exercised; no publication.

## Trends/Alerts and email symbol — 23 November 14:02 UTC
- [x] Related-flow sweep read alternate displays/all email paths/scheduler/live DB functions. Fixed shared access gates hiding read errors. Found reports read→review→DELETE metrics defect; guarded PROPOSED.sql/UNDO.sql prepared only (baseline b2294f9d475f8dcd2ca87dea4ad61814), no application. Original owner HTTP error still unobserved, historical publication mismatch unresolved; jobs/records/permissions/settings unchanged.
- [ ] Exact original owner failure and historical-month restoration blocked: no reachable live tab/owner session, old hosted commit discards error. Fresh read finds 11 metric months but only Oct linked/published monitoring run; do not bypass publication gate. Fiza must refresh after this commit and share new endpoint/code diagnostic.
- [x] Fiza approved14:31 with confirmed export;0174read-only guard applied, expected hash/unchangedACL/45metrics0alerts and rolled-back POSTCHECK verified. Original owner HTTP remains unobserved; historical visibility mismatch remains separately blocked.
- [x] Remove emoji-prone decorative asterisk from both shared email renderers; all other email content/design unchanged.
- [x] Safe code completed: endpoint/code diagnostics for Trends/Alerts/history/no-data, short/all-null history states, visible target axes. Synthetic owner/member desktop/mobile Trends/Alerts pass; final offline1381passed19skipped0failed, focused45pass, harnessbuildOK. Original broad browser test stops at unrelated coder enterprise assertion; no genuine owner acceptance. No data/math/SQL/publish changes. docs/reviews/2026-11-23-trends-alerts/RESULT.md.

## Upload-guidance flow sweep — 23 November
- [x] Read chat entries, setup/upload help, all fallback/draft vendor guides, tours, parser, distinct Tier2 note intake, audit start/reminders/cron and live checklist/readiness/upload gates; detailed read-only flow inventory in prepublish RESULT.
- [x] Fallback guides now share six-item requirements, saved vendor notes preserved separately; chat distinguishes TEST permission/global switch and nested page categories; tour/visible screenshot guidance matches existing privacy refusal. No SQL/settings/stored records/permissions/model/key changes or publication.
- [x] Full1378passes/19skips/0fails; final harness buildOK14:00UTC; synthetic direct Anthropic same-question HTTP200/completed with all required/optional items and TEST-only availability. Genuine-session/browser/appeal/inbox limits carried forward below; no unconditional clearance.

## Pre-publish — 23 November 13:46 UTC
- [x] Restore shared upload knowledge and allowlisted page context in Audit Guide; keep direct model/key and privacy/session limits.
- [x] Same-question direct Anthropic synthetic probe HTTP200/completed, unchanged active narrativev2/model; outbound-context/transport guards pass. No genuine session/provider-flow acceptance claimed.
- [x] Data connections exact copy present; uploads/Gmail/enterprise OFF, Paubox untouched. Applied0166–0173hashes/mirrors match; no new/unapplied SQL dependency in pending diff. Last publication12:49UTC; exact deployed commit unavailable, conservative post-f73 inventory recorded.
- [x] Full1375passes/19skips/0fails across Vitest/Bun/Python; harness buildOK13:49:12UTC; no publication/data/settings/key/email changes. docs/reviews/2026-11-23-prepublish/RESULT.md.
- [ ] Final signed-in preview acceptance: Fiza checks the same upload question and one Summit TEST appeal download; synthetic browser fixture remained at account/root redirect, so no unconditional release clearance.

## Admin Data connections — 23 November 13:01 UTC
- [x] Confirm uploads OFF; replace only the admin empty-state copy, preserving loading/error/table and access behavior.
- [x] Six synthetic empty-state layouts verified at 390/1024/1440 in light/dark, no overflow/browser errors; 11 connector tests and full offline suite1354passed/14skipped, preview buildOK. Genuine signed-in/provider acceptance not checked.
- [x] Read-only setup review: practice owner/Complete via Settings→Connections; athenahealth/ModMed/eClinicalWorks FHIR pending partner approval, no working OAuth; Availity enrollment request only, API not implemented even with credentials; drop bucket exists, external SFTP bridge prepared/not deployed/not wired. Nextech has no direct connector. BAA/uploads gates preserved, uploadsOFF.
- [x] Proposal only: browser-only Summit TEST synthetic row labelled “Demo only — no live connection”, no fake sync timestamp (Never/demo), no credentials/database rows/run history/jobs/errors/alerts, no Sync now. Existing TEST badge alone does not exclude nightly jobs. No demo created, data/SQL/secrets/settings changed or publish.

## Four items — 23 November 12:46 UTC
- [x] Audit Guide uses direct Anthropic/summary key/active narrative model (v2 claude-sonnet-5-5); official endpoint guard, same session/disclosure/streaming/usage limits. No remaining app AI gateway inference; connector/email services retained. Actual provider call/key-organization ownership unpublished/unverified.
- [x] Download-only per-letter Member ID/DOB/individual NPI validated/block missing values; credentials remove Dr prefix. Standard Summit body/closing/signature/enclosure fit one page; oversized letters retain closing with signature. New synthetic PDF inspected; no source/storage changes.
- [x] Shared action-specific buttons/security text; earlier activation/invitation/account-ready copy retained. Existing absolute published logo HTTP200 and168layouts/logo checks pass; no image/style replacement.
- [x] Full1354Vitestpass14skip;111focused+4direct streaming/guard checks; sixsynthetic appeal downloads and sixpractice-owner chat streams. Exactly five approved samples sent12:59:44–46UTC, fiveevents verified. No publish/SQL/data/settings/key changes; genuine session/provider/Gmail/Outlook acceptance unverified.

## Email copy — 23 November 12:40 UTC
- [x] Activation/invitation/account-ready and auth text updated in shared email shell and raw preview; existing design, fixed privacy boundary and sender preserved.
- [x] 1341 offline tests passed/14 skipped;60 layouts passed. Exactly four samples sent12:44:36–38UTC, confirmed four managed events; no accounts, usable tokens, SQL/settings changes or publication. Inbox/Gmail/Outlook acceptance unverified.
- [x] Fiza12:44 confirms practice names stay out; fixed privacy boundary retained.

## Four items — 23 November 12:26 UTC
- [x] Exactly four samples sent12:30:26–28UTC;four managed events verified,24layouts/logo checks pass. Inert auth link, inbox/client acceptance unverified; no additional resend.
- [x] Appeal PDF code/warnings/individualNPI/procedure/CARC50/Re/spacing and two-page synthetic preview complete. Current claims/source do not store Member ID/DOB: actual records warn/printNot on file; source population blocked on separate schema/ingestion approval, no invented values/SQL.
- [x] Disabled enterprise removed from admin sidebar/derived shortcuts; exact direct-page notice/no requests verified; flag unchanged.
- [x] Read-only $28.50=Summitmaskedclaim••0870,line1,CPT99212,event28:deadlineNov21,identified→not_pursuedNov22 00:17:04.072619UTC;zeroNov23events,currentopen13739.23. Guide gatewaySonnet5; summaryv2/chartv4 directSonnet5-5; appealnoAI. Published/key-org ownership unverified.
- [x] Final1340Vitestpass14skip+6Bunpass5skip+13Pythonpass; sixsyntheticUIflows/twoPDFpages inspected/buildOK. No data/settings/keys/SQL/math/RLS/golden/publish changes. Details docs/reviews/2026-11-23-four-items/RESULT.md.

## Password minimum and supplied email reference — 23 November 12:18 UTC
- [x] Signup/reset already enforced12; change-password now reuses same12–128policy, bounded inputs; policy regression6/8/11rejected12/128accepted129rejected. Browser11/12native checks all3forms; settings handler11rejected without account changes.
- [x] Supplied reference compared; smaller logo/asterisk/heading and thin orange bar applied to shared28emails plus raw preview. Fixed PHI-free Hello/copy retained; confirmed3600-second auth expiry added, emailOTP8digits separate from6-digit authenticator.
- [x] Welcome/reset previews refreshed;168layout checks pass; full1327passed14skipped before final expiry-constant regression; no publish,SQL,auth-setting changes or duplicate28-email resend.

## Email redesign — 23 November 11:30 UTC
- [x] Uploads OFF; same verified sender/Reply-To, fixed PHI-free notices and no attachments; no settings/Paubox/publication changes.
- [x] Restyled22app+6auth templates and shared admin preview, unique inbox lines, safe CTA/link fallbacks; no free-form names accepted.
- [x] Verified168renderings(28x3widthsx2colour-schemes), all28visual inspection sheet, privacy and full suite1327passed/14skipped; buildOK. Welcome/reset previews saved. Exactly28accepted/28sent events11:36:05–11:36:20UTC; no usable tokens/accounts/records. Inbox receipt and actual Gmail/Outlook client rendering unverified.
- [x] Reference supplied12:18UTC and hosted expiry confirmed3600seconds; presentation/expiry follow-up completed. Mandatory Lovable app unsubscribe cannot be limited to reminders/summaries; auth samples inert app previews, deployed auth hookup remains unpublished/unverified.

## Report PDF display fixes — 23 November 11:13 UTC
- [x] Follow-up sweep: legacy browser-print fallback explicitly sets dated title; download supplies selected-report filename if server header missing. Tabbed Summary/Findings/Action plan/Team evidence/Scorecard/Recommendations normalize currency prose; legacy A/R sums repeated payer/bucket rows and normalizes all five buckets. Shared RCM/PDF paths already conform; template-source replacement deliberately remains the requested fixed-summary fallback. No stored/example data, jobs, permissions or settings changed.
- [x] Uploads OFF; preserve engines, records, permissions and hold. Display-only summary fallback, five-bucket bar/legend, exact 120+ payer projection, pending exclusion verdict, one owner note, money formatting, print title and web branding.
- [x] Read-only source reconciliation: Organizations takes completed Nov6 Tier1 $22,357.90; held Nov12 run/report stores $22,210.20, display sums rounded areas to $22,211. No release/republish while exclusion hold remains.
- [x] Current open appeal estimate $1,645.18 vs Nov12 $1,923.77: five deadlines expired since report, separate expired cohort rounds $278.60 vs difference $278.59 because aggregates round independently. No engine calls or record updates.
- [x] Same-host synthetic PDF generated; all16pages rendered/inspected, summary/owner note/money text verified. Synthetic browser aging checks390/1024/1173x859/1440: five distinct matching colours/full width/title correct. No genuine signed-in download acceptance claimed.
- [x] Full offline suite1328passed/14skipped/0failed on recheck with15s test timeout (first run unrelated email import timed out at5s; isolated rerun passes); preview buildOK. Commit unpublished; no SQL/secrets/AIcalls.

## Organizations test filter — 23 November 11:07 UTC
- [x] Read-only uploads OFF; five organizations: three non-internal tests, Internal team and Removed users (no access) internal non-client containers. admin_org_list explicitly excludes is_internal; no data changes needed or authorized.
- [x] Reuse shared visibleOrganizations predicate for summary, Table rows and pipeline input so counts/cards follow checkbox; added exact three-practice regressions.
- [x] Seven targeted tests pass; preview build OK. Code-only shared predicate feeds both views. No SQL/data changes or publication.
- [ ] Browser checkbox acceptance blocked: synthetic staff fixture did not pass the two-step/account gate at 390px; no genuine signed-in or wider viewport acceptance claimed. Needs Fiza preview confirmation.

## Company sender and PHI-free notices — 23 November 10:54 UTC
- [x] Uploads OFF; verified notify sender Active. Auth scaffold created six managed templates/routes; latest managed delivery tooling already current. Preserve Paubox settings and no publish.
- [x] All22app/six auth templates use fixed notices with secure links; no free text/identifiers or attachments. Managed From/Reply-To, Gmail standby requires explicit enable (OFF by default), team recipient info@revcontrolai.com. Existing event eligibility/booking lease retained; stable keys collapse repeated team recipients. Paubox settings untouched.
- [x] Source scan: only old Gmail string is private standby sender; visible contact surfaces already info except legal/BAA updated. New BAA PDF furniture contact updated; stored signed evidence/download verification, canonical prose and audit math/RLS preserved.
- [x] Full offline1,322passed/14skipped/0failed; protected app23/auth6previews401/200. Nine notice checks390/1024/1440, two legal contact checks pass, BAA link redirects to login; genuine signed-in download not checked. Saved complete sender/type/recipient/content inventory.
- [x] Sent28synthetic samples (22app+6auth) only to revlensucontrolbilling+emailtest@gmail.com, all accepted and28sent events11:02:42–11:02:58UTC. Summit TEST label/poison fields discarded; no real data/accounts/tokens/audits/SQL touched.
- [ ] Inbox receipt awaits Fiza; deployed event/auth hookup cannot be verified before publication, prohibited. Templates prepared, not a live sender-cutover claim. No further sends/retries/publish.

## Three approved follow-ups — 23 November 10:47 UTC
- [x] Uploads OFF; user-confirmed09:36UTCmanual export accepted as backup reference. Applied approved contract_activate fix byte-exact as0173, mirrored source; baseline65d9e0451462aab02d60b6f72d1233aa and independent posthash75b6d9cc3ed6eb2c4aeec785f9d9570b verified.99targeted tests passed, preview build OK; genuine role acceptance/restore testing not performed.
- [ ] Single synthetic password-reset approved, no user creation: two case-insensitive database lookups and10:50UTCconfigured auth-service paginated account lookup found no eligible non-admin revlensucontrolbilling+…@gmail.com account. Fiza prefers coder, prohibits admin/new user. Blocked on an eligible existing account being identified; no reset sent or sender configuration changed.
- [ ] Two test-practice marks approved, but genuine fresh-step-up admin session unavailable (sandbox signed_out; minted sessions cannot satisfy app guard). Do not bypass admin_set_org_test with direct updates or fabricated claims. Both remain is_test=false; before/actual after totals5all/1test/4non-test/1non-testclient; expected after authorized action5all/3test/2non-test/0non-testclients. Fiza can use existing organization Test checkbox with identity verification. No publish.

## Mark two internal practices as test — 23 November 10:44 UTC
- [x] Read-only preflight: uploads OFF; exact matches QA tester (is_test=false, is_client=false) and Practice revenue management inc (is_test=false, is_client=true). Existing totals5all/1test/4non-test/1non-testclient. Backup reference: user-confirmed23Nov09:36UTCmanual export, not independently restore-tested.
- [x] Existing admin_set_org_test requires admin plus fresh step-up and writes hash-chained activity; existing practice filter uses is_test. Preserve is_client, all practice records, audit math and RLS. No direct-write bypass or schema change.
- [ ] Calls/undo shown; Fiza approved10:47UTC. Execution blocked on genuine admin session with fresh verification; minted preview sessions are insufficient. Projected totals5all/3test/2non-test/0non-testclients; both unchanged on fresh read. No publish.

## Email domain verification and safe invitation test — 23 November 10:32 UTC
- [x] Managed domain notify.revcontrolai.com reports Active; existing application delivery source uses Gmail, no managed templates/sends found before this task.
- [x] Application template/provider inventory read:22legacy app templates remain on configured Gmail (RevControl <revlensucontrolbilling@gmail.com>); Paubox key/verified flag absent and setup untouched. Only a fixed-recipient no-data invitation-test template was added to the separate managed registry; no operational, BAA, report or invitation flow rerouted.
- [x] Sent one PHI-free invitation delivery test to revlensucontrolbilling+notifytest@gmail.com; SDK accepted10:37:54.994UTC, managed sent event10:37:55UTC. Submitted From RevControl <noreply@revcontrolai.com>, managed sender notify.revcontrolai.com. Fiza confirmed Inbox (not spam), matching From/recipient and no patient information at10:42UTC. No real invitation/account created.
- [x] Full Vitest suite1,308passed/14skipped/0failed;87targeted passed. Email preview401without key/200with key, one ready template. Production CSP nonce/strict-dynamic confirmed; sandbox uses a different CSP, so the original nonce check there did not pass. No publish or email SQL.
- [ ] Authentication sender remains unverified: Fiza10:39UTC confirms Auth emails has no templates/From shown and Customize was not clicked;10:42UTC confirms no earlier login/reset message is available. Blocked on separately authorized synthetic auth test or provider sender evidence; do not scaffold auth templates or change existing invitations/Paubox from this verification request.

## Contract activation proposal — 23 November 10:26 UTC
- [x] Prepared review-only SQL and exact undo from fresh live definition (65d9e0451462aab02d60b6f72d1233aa → 75b6d9cc3ed6eb2c4aeec785f9d9570b), retaining practice scope, owner/admin access, verification and activity logging. No application, RLS/settings/record changes or publication authorized.
- [x] Offline eligibility/body/hash and related access regressions: 102 passed, zero failed; saved proposal for separate SQL go. Genuine role-session and isolated SQL acceptance not performed.
- [x] Fresh proposal-only sweep: shared practice/staff activation UI, parent route/nav guards, RPC step-up, service entry/registry/guards/save handler, live activation/save/scope/benchmark/locality definitions, contract RLS and scheduler list checked. Save-with-activation already owner/admin-only; direct activation is the proposal's remaining gap. No other activation callers/writer functions found; targeted102passed again.
- [x] Fiza confirmed SQL proposal only at10:29UTC; leftover coder management controls and inner staff-page coder permission remain unchanged, with no code-only proposal requested.
- [ ] Application awaits separate go after full SQL/undo review and current backup/upload-OFF confirmation; undo would reopen assigned-coder activation.

## Scoped contract/Turnstile flow sweep — 23 November
- [x] Read both contract routes/pages, shared editor, staff/practice navigation, coder parent guard, service entry/registry/guard/handler, live save/activate/scope/benchmark/locality definitions and contract RLS/effective grants. Saving is owner/admin-only; direct table writes have no authenticated write policy. No additional contract_save callers or contract-table writer functions found. Scheduler service list contains no contract service.
- [x] Read login/password/sign-in-link/SSO, signup/free-audit, reset and invite CAPTCHA consumers, shared widget/loader/key/config/verifier, auth-security/signup-check and admin integration diagnostic code. All challenge-bearing screens share the widget, so domain authorization failures affect them together; actual deployed preview keys remain unverified.
- [x] Broader existing regressions: 108 passed, zero failed. No live writes, browser role acceptance, full suite or settings changes during sweep.
- [ ] Separate follow-up only: live contract_activate still permits assigned coders; shared editor management and inner staff contract page still include coder despite enclosing route/service guards refusing it. Exact contract_save-only authorization did not authorize activation/RLS changes; awaiting scope choice for a guarded proposal.
- [ ] Turnstile allowlist still blocked by declined Cloudflare connection; need Hostname Management list with keys hidden. Generic widget recovery text does not specifically explain 110200; read-only scope preserved.

## Contract guard and read-only Turnstile check — 23 November 10:19 UTC
- [x] Manual export completion evidenced by supplied email screenshot; automatic-backup timestamp was not supplied. Uploads OFF and baseline verified before applying approved SQL verbatim as 0172; independent postcheck matches 3b7730b30b8d697d242fd49a1f1a4d60.
- [x] Read-only Turnstile logs: fourteen 110200 failures for revcontrolai.com at 09:45:12–09:45:58 UTC. Production configuration responds on live and both custom domains; external preview configuration returns 401. Nineteen targeted regressions passed.
- [ ] Complete Turnstile allowed-hostname inventory: Cloudflare connection declined; need widget Hostname Management list with keys hidden. No keys or publication changed.

## Practice appeal PDF polish — 23 November
- [x] Practice-only letterhead, optional per-download logo/credentials, one-inch margins, claim table, dotted ICD-10, signature/enclosures/footer; address warnings and synthetic Summit preview; no SQL or publish. Genuine signed-in download not checked.

## Fiza's approved live SQL — 20 November 17:12 UTC
- [x] Applied approved ledger body, all hash/postfilter checks passed; Summit802/$14,256.53,15/$32,278.22,799line-backed,9not_pursued,10unchanged events. Restricted stats invocation denied; identical read-only SELECT totals reported without widening grants.
- [x] Applied exact Complete plus legacy monitoring eligibility; no November catch-up; existing November dispatch unchanged.
- [x] Applied elevated table grants/postgres defaults; permission failure rolled back whole first attempt, authorized retry omitted only supabase_admin defaults/check. Existing direct/effective elevated grants0; eight creator-default entries remain and are reported.
- [x] Saved contract_save coder-refusal SQL and exact undo, unapplied; six permission/body regressions pass. Email recipient permission saved and obsolete checklist blocker removed; no booking/email receipt claimed.
- [x] Migration mirrors/exact comparisons and offline1,301passes/19skips/0fails verified; final result saved. No publication or email.

## Fiza's publish-readiness review — 20 November 16:56 UTC
- [x] Reviewed complete saved ledger v2 and Complete monitoring fix/undo for verbatim chat delivery; neither applied.
- [x] Audited live catalog/pending dependencies; fixed PDF bundle refusal classification with five regressions, preserving browser downloads only for exact missing endpoint.
- [x] Verified 58 live invokers/32 authenticated-executable, 113 tables/445 grants and two creator defaults; final guarded revoke/default-privilege proposal and captured undo saved, unapplied.
- [x] Saved five-role manual checklist and exact publish-before-SQL effects; hosted acceptance/contract coder DB discrepancy explicitly limited. No publication or emails.

## Landing polish rollback — 20 November 17:00 UTC
- [x] Restored only d5db79f4 public polish to its parent; preserved legal support pin and newer security/email/PDF work, earlier calculator-only fix and UI Pack.
- [x] Browser home/calculator plus five public pages at390/1024/1440 passed; screenshots inspected. Offline1,295passed/19skipped/0failed; preview buildOK. Earlier design quirks restored intentionally; no publish.

## Fiza's final push — 20 November 16:38 UTC
- [x] Applied 0168 Admin alerts v2 after upload/hash preflight and mirrored bytes; nine legacy kinds unchanged, service-only new functions and one hash-chain install event. Caller integration in preview; genuine Admin feed/receipt acceptance blocked by protected session access.
- [x] Saved per-step load/A/B/C/role/timing blockers: exact manifest/cleanup, immutable evidence, upload gate, protected sessions and outbound limits prevent safe execution. No test artifacts created; no cleanup claimed exercised.
- [x] Non-legal invitation rename and operational support contacts completed; existing RevControl logo/titles/portal/admin/Guide/help already branded. Legal contact/prose and stored signed evidence preserved.
- [ ] Paubox sender code/tests complete, Gmail retained; activation/receipt blocked because secure key form was declined. Need key and verified domain/inbox before controlled activation.
- [x] Six Draft for counsel review documents and production/staging/restore/upload-opening runbook saved in docs/compliance; no migration/cutover or uploads opening authorized by documents.
- [x] Saved pre-publish checkpoint inventory/dependencies; v4 active, uploads OFF, preview build OK, 1,293 offline passes/19 skips/0 failures. Three-size public report, wordmark and preserved legal contacts pass; nothing published/emailed.

## Fiza's seven tasks — 20 November 16:13 UTC
- [ ] Organizations coder-access SQL: blocked until today's backup timestamp is user-confirmed; then apply approved SQL once and verify roles.
- [ ] Ledger: guarded combined proposal/undo, read-only history in preview, reader inventory and automatic non-line supersession proposal; SQL awaits go.
- [ ] Inventory elevated public-table grants and save exact revoke/undo; do not apply.
- [ ] Extra-feature synthetic acceptance, safe code fixes and setup/cleanup proposals where needed; SQL awaits go.
- [ ] Appeals timeout: evidence-backed index/query proposal/undo; do not apply.
- [ ] Disabled-feature current state/readiness; diagnose and fix enterprise request noise in preview, without enabling features.
- [ ] Save and paste complete extra-feature PRD and final task table; no email or publication.

## Landing-page polish brief — 20 November 15:22 UTC
- [x] Read both uploaded briefs; second is byte-identical. New dark-only calculator and site-wide direction supersede this earlier calculator-only appearance; broader implementation remains pending, not completed in the calculator pass.
- [x] Third brief authorizes direct implementation; verified real uploads OFF. Scope: public presentation, navigation and calculator formatting only; no SQL, audit math, logo, hero asset or publication.
- [x] Applied scoped public design, shared navigation/footer, visible timeline/report CTA, Security cards and formatted dark calculator; logo, hero asset, calculations and permissions unchanged.
- [x] Public light/dark checks at 375/768/1024/1440; calculator, FAQ, keyboard dialog and CTA flow verified. Offline 1,276 passed, 19 skipped; no publication. Lighthouse and genuine account submissions not checked.

## Calculator design — 20 November 15:13 UTC
- [x] Inspect reference, calculator, theme overrides and safety setting (real uploads OFF).
- [x] Calculator-only visual fix approved; formula, inputs, labels and CTA preserved.
- [x] Match website surfaces/typography; nine calculator checks pass at 390/768/1024 in Light/Dark/System-light, including keyboard slider, input recalculation, validation, CTA and axe contrast. Desktop verification timed out; broader inspector unavailable. Offline suite 1,273 passed, 19 skipped; preview build OK. No publication.

## UI Pack 01 — 20 November 14:51 UTC
- [x] Read house rules, project record, theme tokens, routes and existing effects; verify real uploads OFF.
- [x] Scoped effects plan approved; homepage, portals, reports and shared controls unchanged.
- [x] Browser-audited eligible sections; Security below-viewport cards and Free audit Questions heading use calm E17. Pricing skipped because its group starts above the fold. Thirty width/theme/page axe checks pass, OS/account reduced motion, print, keyboard Tab and synthetic form entry pass; 1,273 offline passes, 19 skips, zero failures; preview build OK. No SQL, email or publication. See docs/reviews/2026-11-20-ui-pack-01/RESULT.md.

## Follow-up — 20 November 14:11 UTC
- [x] Apply approved Appeals access SQL and inspect grants/policies; post-publish account tests remain user acceptance.
- [x] Propose non-deleting Summit ledger supersession with status/event preservation, SQL/undo and read-only totals; application and history UI await separate go.
- [x] Verify deployed/preview PDF paths and preserve existing browser printing only for explicit missing snapshots; three synthetic button flows pass, genuine Summit download remains user acceptance.
- [x] Include saved tasks 8, 9, 13 and 14 in the closing report; historical inventory remains qualified.
- [x] Read-only denial-deletion impact: same-file re-upload, file deletion, retention purge and deletion requests; deletion rules unchanged, three Appeals remain.

## Fiza's ordered 14 tasks — 20 November 12:54 UTC
- [ ] 1 Appeals: refreshed SQL/revoke, preview access/reminders, final grants and three-role acceptance; backup and isolated acceptance required before SQL.
- [ ] 2 Summit-only ledger: live-adapted step-2 SQL/undo and read-only reconciliation; no application.
- [ ] 3 Existing report web/PDF presentation and screenshot provenance; no report creation/publication.
- [x] 4 Current Admin alerts to v2 mapping; retain every visible kind, review-only edits.
- [ ] 5 Calendly configuration/fallback and call delivery latency investigation/fix.
- [ ] 6 Invitation and verification welcome templates/previews.
- [ ] 7 Read-only rename inventory, including marked legal text.
- [ ] 8 Extra feature roles/switches/usage/error inventory.
- [x] 9 In-memory 100,000-line parser benchmark, each format separately.
- [ ] 10 Twenty-practice load setup/cleanup proposal, preserve existing records, wait for go.
- [ ] 11 Three synthetic end-to-end journeys and cleanup proposal, wait for go.
- [ ] 12 Seven-user/two-practice role matrix and cleanup proposal, no migration, wait for go.
- [ ] 13 OCR and locality import/mapping proposals with SQL/undo, feature off.
- [x] 14 Include full saved Organizations coder-access SQL and undo, unapplied.

Current blockers: 1 isolated database/three-role acceptance; 2 status-preserving ledger mapping; 3 immutable PDF bundle; 5 hosted two-minute delivery; 6 hosted verification template; 7–8 complete hosted/usage inventory; 10–12 exact safe manifests/cleanup and go; 13 CMS manifest/schema acceptance.

All tasks: uploads off, synthetic-only, emails only to approved Gmail plus-addresses, no publication. SQL outside task 1 waits for explicit go.

## Sidebar corrections — 20 November 12:21 UTC
- [ ] Await go for sidebar-only positioning, tooltip, hover, spacing and keyboard-focus fixes in both portals.
- [ ] Verify scrolling, collapsed/expanded states, light/dark/system, phone/tablet/desktop and browser zoom; run offline tests; no publication.
- [ ] Capture scrolled, hover and tooltip screenshots in light and dark; no reference comparison requested.

## Portal sidebar — 20 November
- [x] Shared sidebar revised: 40px icons, 44px rows, PAGES label, flat panels and orange hover; access and branding preserved.
- [x] 45 synthetic role/width/theme navigation checks passed; 1,259 offline tests passed, 19 skipped; preview build OK. Captured collapsed/expanded/hover light/dark screenshot sheets.
- [ ] Reference-side comparison awaits missing reference images and HTML; genuine signed-in and full accessibility certification remain unverified.

## Dashboard logo — 20 November
- [x] Shared navbar/drawer logo sizes and surrounding spacing for all existing roles; public pages unchanged.
- [x] Synthetic five-role/20-size-theme checks passed; 1,236 offline tests passed, 14 skipped.

## Replacement logo — 20 November
- [ ] Use the newly supplied full-image logo across marketing, auth, dashboards, reports and emails; replace separate vector lockup and refresh icons.
- [ ] Verify logo rendering, spacing, themes and offline tests; preserve signed agreement evidence and do not publish.

## Team email, report views and coder access — 20 November
- [x] Team-only footer, report-view dedupe and verified coder workspace/app-server restrictions. Synthetic browser checks and 1,255 offline passes, 19 skips, no failures.
- [x] Saved Organizations list SQL and undo for review only. No database changes or publication.
- [ ] Direct database enforcement awaits separate approval and isolated acceptance; the unapplied proposal covers the list only.

## Admin alerts v2 — proposal only, 19 November
- [x] Save v2 SQL, guarded undo, dormant preview code, tests and alert inventory.
- [x] Saved-code 22 passed; app 1,210 passed/14 skipped. Review files only; no migration, email or publication.
- [ ] Isolated SQL, permissions, concurrency and delivery acceptance: blocked by disposable database setup and separate approval.

## Medicare locality pricing — proposal only, 19 November
- [x] Confirm ZIP 10001 is CMS 1320201 and compare with the saved Tier 1 report; no Summit record changes.
- [x] Save draft SQL, exact engine undo and the code plan under docs/reviews/2026-11-19-medicare-locality; no migration or publication.
- [ ] Isolated SQL, import and pricing acceptance require a working disposable database and separate approval; not part of the read-only comparison.

## Launcher look — 17 November 12:17 UTC
- [x] Shared orange glass orb and white card greeting use existing tokens; no robot assets remain. Chat opening unchanged.
- [x] Greeting close, once-per-session and six-second expiry verified; mobile reserves a temporary scrollable content area above bubble. Desktop/mobile light/dark/system axe clean; reduced motion checked.
- [x] Full suite 1,205 passed/14 skipped; no database changes or publication. Signed-in browser checks used synthetic data.

## Sign-out flow sweep — 17 November
- [x] Read all automatic/manual browser sign-outs, guards, server security checks and five live security function definitions; preserve permissions and idle limits.
- [x] Correct account-load/refresh first-error sign-out with four-error retry; reset periodic errors when account changes. Synthetic load/poll recovery, four-error local sign-out and manual global sign-out checked.
- [x] Full suite 1,205 passed, 14 skipped. SQL record remains proposal-only; genuine multi-device idle testing unavailable.

## V5 rerun follow-up — 17 November 12:08 UTC
- [x] Saved v5b rerun complete: E/M 204/204, procedures 132/133; CLM501216 regression fails third gate. Report all six coding differences.
- [x] Stopped on failed gate; no save-version-5 or activation SQL, no activation or publication.

## Audit Guide portal restyle — 17 November 11:40 UTC
- [x] Approved visual-only plan; preserved layout, text and behaviour, no SQL or publication.
- [x] Applied scoped portal tokens and shared brand orb; removed unused robot asset. Orb opens existing full chat, no separate panel exists.
- [x] Synthetic full-chat welcome/messages at 390/1024/1440 in light/dark: no horizontal overflow or axe A/AA violations. Offline suite 1,205 passed/14 skipped; genuine sessions and AI sending not tested.

## Appendix snapshots — proposal only, 16 November
- [x] Read-only inspect publication triggers, appendix projections and version/PHI/plan guards; uploads OFF.
- [x] Save full unapplied SQL, evidence-preserving undo and code plan in docs/reviews/2026-11-16-appendix-snapshot; no application edits.
- [ ] Implementation, SQL application and synthetic acceptance await separate approval and disposable TEST database; retention and 100,000-row publication latency must pass before activation.

## Admin alerts — PRD 18.3, 16 November
- [x] Plan approved; prepared docs/reviews/2026-11-16-admin-alerts/fix.sql and exact-function undo.sql; no application.
- [x] Preview shared hourly publisher wiring, consolidation and default-OFF switch; future timestamps/detectors proposed only. Retained unrelated alerts/settled records.
- [x] 68 final focused tests pass; earlier full offline run 1,226 pass/14 skip. Missing-detector refusal verified; final checks recorded in README.
- [ ] Isolated SQL/detector/concurrency/rollback/role and persisted outbox/feed acceptance: blocked by absent disposable staging pair/TEST_DB_URL and Docker. Backup + separate SQL go still required; do not publish missing-RPC preview.

## AI report summary repair — preview only
- [x] Raise summary output allowance to 2,000; preserve strict schema and number/headline checks; restore explicitly labelled template fallback.
- [x] 35 targeted regressions and 1,200 offline tests passed (14 skipped); one no-save TEST dry run passed schema/numbers/headline in 9.984s, 1,307 output tokens.
- [x] Saved docs/reviews/2026-11-16-ai-summary/RESULT.md; report/ledger hashes and usage count unchanged. Historical reply bodies absent, so exact broken field remains unverified. No publication.
- [x] Cross-app source sweep: aligned admin probe with numbers/headline validation; 37 focused summary tests pass. Final full suite 1,201 pass/14 skip/1 unrelated exact-two-day email-timing failure (isolated 17 pass); no additional AI call or publication.

## Chart review v5 — preview-only candidate
- [ ] Build separate typed documentation-flag candidate and tests; keep v4 active and unchanged.
- [ ] Sequentially re-certify 204 E/M cases and 133 procedure lines with no v4-correct regressions; retain every case difference.
- [ ] Measure v4/v5 flags per note, rerunning v4 only because the original results omitted flags.
- [ ] Report all gates; no activation, database write or publication.

## Controlled Tier 2 wakes — 16 November 14:40 UTC
- [x] Apply approved six-visit reset; audit entry 5234. No backup export required for this synthetic-only reset by explicit approval.
- [x] Six manual wakes 794–799, one at a time; each marker matched and each retry succeeded in 8.258–17.714 seconds. No undo or QA.
- [x] Save unapplied wake-condition fix and exact captured undo in docs/reviews/2026-11-16-tier2-wake.
- [x] All six done; run qa_pending. Compare latest 20 results; retain original six TIMEOUT rows and classification caveats.

## Offline-only GitHub Actions — 13 November 15:41 UTC
- [x] Add all-push/PR offline Vitest, Bun, Python and type-check workflow; pin installed runners and block test network access.
- [x] Make database/staging CI and migrations manual-only, preserving their acceptance checks.
- [x] Full offline suites: 1,188 Vitest + 6 Bun + 13 Python passed; 19 skipped, 0 failed. Workflow YAML and frozen install verified. GitHub execution/branch protection are not available locally.

## Six synthetic chart retries and publication marker — 13 November 14:59 UTC
- [x] Save guarded reset/undo proposals in docs/reviews/2026-11-13-tier2-retry; no SQL executed. Live claim accepts retained TIMEOUT history; six guards verified read-only.
- [x] Reset applied 16 November 14:36:44 UTC by explicit go; first-visit gate waived. Original reviews retained; undo not run.
- [x] Add a fixed PHI-free one-visit worker marker; no publication or retry-rule changes.
- [x] Run focused retry tests: 12 passed; preview build OK. Hosted results wait for the approved reset.

## Black-box UI on /app — 13 November 14:38 UTC
- [x] Reproduced action text matching its fill in both themes; approved smallest shared link-colour fix.
- [x] Excluded styled action links from prose-link colours; six synthetic width/theme checks, focus and keyboard settings navigation pass. No business logic, SQL or publication changes.

## OIG refresh — read-only, 13 November 14:01 UTC
- [x] Read-only check at 14:02:40 UTC: no new reload since 13:45 or activation audit; old active version remains 80,583 distinct people. New-click source/business/delta/time unavailable; no refresh/retry invoked.

## Approved database sequence — 13 November 2026
- [x] Verify private export metadata and real uploads OFF.
- [x] Apply and verify exact LEIE count-query replacement (0157); grants unchanged, active list unchanged.
- [x] Apply monthly dispatcher (0158) and November record; strict grants failed on platform-added sandbox_exec SELECT/INSERT; reviewed undo applied (0159), November record removed, dispatcher disabled.
- [x] Monitoring retry 0160 applied with sandbox_exec revoked; direct ACL/RLS/November checks pass, strict effective-access check fails on platform-wide roles. Undo 0161 applied and November record removed; dispatcher disabled.
- [x] Restore monitoring with corrected direct-grants check (0162); November one-run row present, RLS on, sandbox_exec absent, platform-wide roles accepted.
- [x] Remove managed monitoring-monthly job 6; fresh schedule listing confirms absence and seven other schedules unchanged.
- [x] Apply reviewed idle SQL (0163); direct ACL/RLS/function grants pass, all 69 SELECT-wrapper policies byte-identical.
- [x] Record migration numbers, mirrors and checks; no publishing, token rotation, Review queue or held-report changes. See docs/reviews/2026-11-13-leie-monitoring/APPLY_RESULT.md.

## Booking email (approved code; SQL/delivery blocked)
- [x] Approved signed-in-only/no-booking-Turnstile changes and shared-provider delivery; uncertain sends retry as selected, Gmail/Postmark delivered duplicates remain possible.
- [x] Rechecked repeated SQL application request: 0164 already applied; do not apply it twice. Summit flag still OFF; guarded activation requires fresh authenticator proof.
- [x] Reviewed absent live form foundation and old SQL/undo; confirmed team inbox; plan approved.
- [x] Native report form, safe team-only template, confirmation, admin list, atomic-claim dispatch and synthetic tests prepared; no CRM/applicant message.
- [x] Applied revised signed-in SQL as 0164; direct table/column/function ACLs and SELECT-wrapped restrictive policy pass; migration mirror byte-identical; 20 offline booking tests passed.
- [ ] Enable Summit-only call_requests (enabled, 0% rollout, Summit allow-list); existing reviewed admin action rejected 42501, blocked on fresh authenticator proof. No direct flag-table bypass.
- [ ] Verify persisted intake/concurrent rates/delivery in isolated staging; unpublished booking code removes Turnstile and the Resend-only gate. No configuration changed.
- [ ] Complete 390/1024/1440 UI verification; synthetic session fixture loops in account loading, no real session bypass.

## Server-side report PDF (approved foundation; snapshots blocked)
- [x] Existing host/fonts/PDF drawing feasibility reviewed; plan approved, no alternative vendor.
- [x] On-demand registered handler, identifier-only input, fail-closed version-bundle dependency/logging, renderer and OFF switch prepared; old Print stays while OFF.
- [x] Offline synthetic PDF text tests verify recorded values, Unicode, score and page numbers; handler tests verify request identity/version/logging refusals.
- [ ] Complete version-bound snapshot/export bundle SQL/undo and role/Free/publication tests; blocked on reviewed snapshot design and isolated database. Do not read live appendix fallback.
- [ ] Full web-section/branding/layout parity and full Summit PDF sample; blocked on immutable appendix evidence and eligible published-version selection. No sample was fabricated.

## Transactional email coverage (approved code completed)
- [x] Six families exist; installed triggers and selection transaction reviewed read-only, privacy and timing code corrected.
- [x] Reuse Admin settings > Email preview as a no-send screen with fictional examples, including 2/5-day reminders.
- [x] Offline privacy/timing/attachment tests and synthetic 390/1024/1440 admin checks; no SQL or publication (docs/TRANSACTIONAL_EMAIL_COVERAGE_2026-11-13.md).
- [ ] Certify hosted delivery and schedule-to-provider execution; blocked on separate staging project and allowlisted inbox. No live test sends authorized.

## Vendor upload help (approved, completed)
- [x] Draft three vendors × four export sections with sources/review caveats and Draft, pending review labels.
- [x] Match guides to checklist rows, share billing-system selector and reuse Connect my system; preserve readiness rules.
- [x] Four focused tests passed; nine synthetic system/width states and three dialog openings checked; screenshots captured, no publication. Vendor menu validation remains pending external review (docs/UPLOAD_HELP_REVIEW.md).

## Separate test-project suite (approved preparation)
- [x] Prepare guarded six-role table/admin-function harness and strict missing-coverage checks.
- [x] Prepare synthetic PRD A/B/C UI scripts with persisted QA/report readback and outbound evidence requirements.
- [x] Prepare 20-concurrent submission, streaming 100,000-line/1 GB generator and real-parser timing script.
- [x] Verify 22 focused offline tests and 3 Python syntax checks; save docs/TEST_PROJECT_RUNBOOK.md. No live access, schema changes or publication.
- [ ] Complete exhaustive valid per-table/admin-function fixture recipes and changed-value probes; blocked on the isolated staging catalog/fixture setup (legacy generic matrix cannot certify all positives).
- [ ] Run hosted role/journey/load acceptance and validate selectors, evidence and cleanup; blocked on the separate test copy, genuine accounts, current BAA/QA fixtures, mail/CRM observer and scoped cleanup.

## WCAG accessibility audit — approved preview fixes
- [x] Initial public axe checks and source audit completed; confirmed Signup link/Pricing scroll issues and portal label/semantics findings. Saved per-page initial inventory in docs/reviews/2026-11-16-wcag/INITIAL_REVIEW.md; no code fixes yet.
- [ ] Audit every requested public/portal page at 390 and 1440 px with axe, populated synthetic portal fixtures, keyboard/focus and 200% zoom checks.
- [x] Fix confirmed labels, shared selector semantics, scroll focus, link distinction, heading order and badge/BAA contrast without database changes.
- [x] Save per-page Fixed/Left results in docs/reviews/2026-11-16-wcag/RESULT.md; 16 focused tests pass, 36 final targeted portal and 12 public rechecks have no axe violations. Full populated keyboard/zoom/theme coverage blocked by missing fixture contracts; broad expanded scan timed out. No publication.

## Eight admin alerts (blocked before implementation)
- [ ] Unify email and Control Center alerts with per-issue UTC-day deduplication; waiting for reviewed SQL approval and isolated database tests.
- [ ] Replace overlapping emitters, add eight-condition/concurrency/privacy tests and verify both delivery paths; waiting for the SQL foundation.

## Chart-review correction (approved, completed)
- [x] Limit each worker tick to one visit with a bounded AI timeout and up to three persisted timeout attempts.
- [x] Refresh sample progress and show reviewed/failed/pending counts.
- [x] Test queue budgets, retry exhaustion and synthetic screen refresh; report existing failures without retrying them.

Approved code-only work completed; no database changes or publication.

- [x] Documentation-audit status: actual reviewed-visit progress, no engine count or seconds estimate.
- [x] Appeals: singular/plural day counts wherever displayed.
- [x] Letter contacts: selected existing contact suggestions, editable fields, account/practice/payer-scoped browser reuse, no repeated payer heading.
- [x] Verify existing synthetic summary connection test and result codes; preserve safeguards.
- [x] Hourly monitoring dispatch with safe not-installed result; retire legacy jobs routes in code only.
- [x] Save sourced dermatology laterality candidates for coding-lead review; keep check disabled.
- [x] Run safe local tests and synthetic UI checks; report unverified live integrations and schedule dependency.

Deployment prerequisite (not authorized here): install reviewed monitoring dispatch SQL and retire the active old monthly schedule before publishing the route deletion.
- [x] Chart review v5: finish certification (done 17 Nov: E/M 100%, proc 97.0%, 1 regression CLM500429 -> gate FAIL) from checkpoint (54 E/M left, 133 procedure lines, fresh v4 flag baseline); report vs gates; v4 stays active, no publish.

- [x] Sign-out fix: 4-error retry, local scope for automatic sign-outs, 3 tests, full suite
- [x] Propose (not apply) sign-out record SQL + undo

## Tier 1 and Tier 2 Download PDF
- [x] Share the Tier 2 cover with the PDF, separate the sample from the annual projection, and remove unrelated Tier 1 PDF sections.
- [x] Style both PDF exports and show a verified test-practice label in the print header.
- [x] Verify both Download PDF flows with synthetic data and check the web reports at 390, 1024 and 1440 px in light, dark and system modes.
- [ ] Group findings by visit and combine the modifier finding only with snapshot-matched visit/billing evidence; published findings lack those links.
- [ ] Capture side-by-side Summit web/PDF screenshots; requires a working signed-in preview session.

- [x] RevControl rename: naya CDN logo har jagah, user-visible REVLENS->REVCONTROL, favicon symbol crop, 1236 passed/14 skipped, homepage+login visual pass. BAA signed-PDF header abhi purana white embedded mark (white variant nahi); team inbox email address unchanged. Publish nahi.

## Global app-wide search (Cmd+K palette) — 24 November
- [x] Search button made a perfect circle (46×46 wrapper, 50% radius, circular hover/focus) — commit 46ab7923.
- [ ] Build global search: central registry (pages auto from sidebar items + settings/sections/actions gated by visible pages), scored matching with keywords/synonyms, grouped results, recent searches (localStorage, 5), Ctrl/Cmd+K + "/" shortcuts, keyboard navigation, deep-link scroll + orange pulse highlight, mobile full-screen, light/dark. No backend record search, no new dependencies (reference Spotlight component's framer-motion blob not adopted).
- [x] Global search verified in browser (button, Ctrl+K, fuzzy "setings"→Settings, Enter→/app/settings?tab=security, Recent searches, no-results state). 10 unit tests pass; typecheck + build OK.

## Remove harsh black focus outline — 24 November
- [x] Replaced black focus outlines (global rules + dashboard `--ui-action` rule + landing hero) with soft orange `rgb(241 90 36 / 0.55)`; added `--color-ring` token; mouse-focus reset; borderless Spotlight search input (specificity-safe); inputs get soft orange border+ring on focus. Verified by Tab-through in browser: all 14 focused elements show orange; search input shows no outline/shadow. Full suite 198/198 files pass; build OK.

## Onboarding & BAA fixes — 30 November
- [x] Add provider modal: stacked Locations served checkboxes with gap, removed forward arrow from Cancel (kept on Save), highlighted duplicate NPI inline naming the existing provider.
- [x] Providers step: matched Staff Add button size/style to Add payer, added Credential and Billing provider columns, removed repeated Main payers empty-state copy.
- [x] BAA step: server UTC timestamp with practice time zone or UTC label (removed browser clock preview), Version date label, Practice address pre-fill from primary location, dynamic missing-fields status including Title and Signature, required first and last name (client + server), legal entity helper text, unwrapped hard PDF line breaks, verified pre-BAA upload blocks (UI, Dropzone, ClaimScrubber, connectors, storage RLS, RPCs, files trigger).
- [x] BAA content (Fiza-approved): updated product name/domain to RevControl / revcontrolai.com and Privacy Officer notice email to privacy@revcontrolai.com, synced canonical hash and tests.

## Upload templates — 1 December
- [x] Download template (CSV/Excel) per checklist item, all-templates ZIP, 835/837P spreadsheet hint, Instructions sheet, example-row skip; staff roster keeps optional dob with "Do not add patient details". No SQL. Publish needed.
