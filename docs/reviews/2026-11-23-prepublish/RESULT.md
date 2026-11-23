# Pre-publish review — 23 November 2026

## Decision
Offline/code checks pass, with real uploads kept OFF. Do not treat this as unconditional release acceptance: a genuine signed-in chat and appeal download still need Fiza's preview confirmation. Nothing was published, no email sent, and no SQL/data/settings/key changes made.

## Flow sweep — latest findings (supersedes the initial four-report answer below)
Rule: whenever a practice asks what to upload, guidance must match the actual checklist, use service-line exports, distinguish current A/R from historical billing, and never equate TEST-only upload permission with the global real-upload switch. No patient contents belong in chat.

| User-facing place | Code read in this sweep | Result |
|---|---|---|
| Full chat, quick “Prepare my uploads” question, new/saved conversations | app.assistant.index.tsx, app.assistant.$threadId.tsx, api/assistant.ts, assistant-threads.ts | Same server prompt/transport for all; shared knowledge expanded to all six checklist items. TEST permission now described per practice, not as global real uploads. Browser screenshot button disabled, pasted-file submissions refused locally, crop/blur invitation removed; server refusal retained. Saved threads not rewritten. |
| Dashboard chat link and floating launcher | Dashboard.tsx, AuditGuideLauncher.tsx, PortalLayout.tsx | Both open the same chat; no separate prompt. Unchanged. |
| Page-aware help and “Show me on this page” | TourProvider.tsx, tours.ts, chat route | Fixed allowed pages retained; nested report/mapping paths now normalize to their page category without sending record IDs to Anthropic. BAA tour no longer promises signing opens a closed upload switch; screenshot invitation corrected. |
| Upload center and compact setup upload step | Upload.tsx, UploadCenter.tsx, Onboarding.tsx | Both share UploadCenter, checklist RPC, BAA gate and uploads_open. No readiness or upload-switch behavior changed. |
| Three reviewed draft vendor guides | DraftExportHelp.tsx, uploadHelp.ts | Shared required-report/date/format details remain consistent. Draft labels and vendor locations retained. |
| Other billing-system export guides and saved help articles | pmGuides.ts, ExportHelp in UploadCenter.tsx | Legacy incomplete/summary-only instructions replaced with shared export requirements. Saved vendor notes preserved and displayed separately; they cannot replace current requirements. No help_articles row edited. |
| File selection and server parsing | Dropzone.tsx, constants.ts, parse-file.server.ts, upload-source.ts | Billing formats and bounded ZIP checks align; PDF EOBs rejected. X12 precedence unchanged. Read, not a live upload test. |
| Tier 2 documentation-note intake | Tier2Sample.tsx | Separate PDF-text/DOCX/TXT/ZIP flow, not billing export intake. Unchanged; no blanket PDF refusal introduced there. |
| Public free-audit FAQ | FreeAudit.tsx | Correct three core report types; concise navigation copy, not a conflicting export specification. Unchanged; homepage untouched. |
| Audit start and background delivery | start-audit.server.ts, send-email.server.ts, cron/$job.ts, fixed reminder notice | No second chat prompt or model path; missing-data notices direct users to the checklist. Existing reminder/outbox and queued-audit behavior untouched; no jobs/sends executed. |
| Database checklist/readiness/upload enforcement | Live upload_checklist, onboarding_status, uploads_open definitions; register_file/storage gate catalog checks | Three required plus optional denials, fee schedules and staff roster. TEST upload exception exists while global uploads are OFF. Application guidance corrected to match; no SQL or permissions changed. |
| Admin Data connections | admin.connections.tsx | Both requested paragraphs present; unchanged. |

Latest synthetic direct Anthropic probe returned HTTP 200 and completed with the unchanged model/key. It now gives all three required reports, **three optional items**, formats and date ranges, and explicitly says **Summit TEST upload permission does not open real uploads globally**. No patient/practice records were used or written.

Latest full checks: **1359 Vitest + 6 Bun + 13 Python = 1378 passed, 19 skipped, 0 failed**. Final harness build **OK at 14:00:00 UTC**; git diff --check passed. Browser/genuine-session, signed-in appeal readback and actual Gmail/Outlook limitations remain exactly as below; no new UI acceptance claim.

Additional changes for the next publish: shared fallback export guidance (including optional fee schedules/staff roster), saved-note presentation, per-practice TEST upload wording, safe nested-page categories, corrected tour/privacy wording and inactive screenshot control. No schema dependency, settings/flag/key/model change, stored settled record change or publication.

Sweep files: src/data/uploadHelp.ts, src/data/pmGuides.ts, src/components/upload/UploadCenter.tsx, src/components/upload/AGENTS.md, src/lib/tours.ts, src/routes/api/assistant.ts, src/routes/app.assistant.$threadId.tsx, tests/assistant-direct.test.ts, tests/upload-help.test.ts, roadmap.md and this review. SQL/secrets needed: **none**.

## Audit Guide correction
The direct-provider migration retained the base system prompt and server-read progress. It did not include detailed export guidance or the previously visited page. The exact short answer “Open the Upload center.” also exists as an intentionally mocked test response; that is not evidence of a real Anthropic reply.

The server now reuses the Upload center's shared export guidance (three required reports, optional denial report, date bases and formats), reads uploads_open fail-closed, and accepts only page names from its fixed page list. The browser submits the last non-chat page without query strings. Screenshots remain refused, disclosure/session/usage guards remain, and no model/key change was made.

The active narrative row is version 2, model claude-sonnet-5-5. Two direct official Anthropic calls with only in-memory fictional Summit TEST progress returned HTTP 200. The first diagnostic used 1200 output tokens and was truncated; the second used the route's 4000-token allowance and completed. These calls do not prove app session authorization or server usage-row readback; they were direct synthetic provider probes with no database writes.

### New answer — concise excerpts of the completed provider response
“You need **3 required reports** and can add **1 optional** one. Real uploads are **not open yet** ... prepare the files now ... [Upload center](/app/upload) ... until uploads are enabled.”

- **835 remittances / payment detail:** last 12 months (minimum 6), by remittance/check date; original 835 or service-line CSV/Excel payment detail; include all payers/locations and zero-paid/denied lines.
- **837P claims / charge detail:** last 12 months of service dates (minimum 6), matching payments; original professional 837P or service-line CSV/Excel charge detail; all providers/locations/payers, paid/unpaid/denied claims.
- **A/R aging snapshot:** current as-of insurance A/R grouped by payer; CSV/Excel with 0–30, 31–60, 61–90, 91–120 and over-120 buckets; retain older balances, separate self-pay.
- **Optional denial report:** same period, by denial date; service-line CSV/Excel with original CARC/RARC/reason codes.
- **Formats:** .csv, .xlsx, .xls, original 835/837P; ZIP of supported originals. PDF EOBs/screenshots do not replace billing exports.
- Prepare exports while uploads are closed; complete Workflow questions; never paste report contents or patient details into chat.

## Data connections
Both exact requested paragraphs are already present in src/routes/admin.connections.tsx, including “Practices currently share data by secure file upload.” No second edit needed. No demo row created.

## Safety and dependencies
- Fresh database reads: uploads.accept_real = false; uploads_open, assistant_daily_limit, my_context, onboarding_status and admin_connections exist.
- Current server environment: Gmail fallback enable is false; managed remains selected. No credential values logged.
- Paubox delivery code unchanged against the release baseline; no setting/key mutation. Key remains absent here, so this is not Paubox activation or delivery acceptance.
- Groups & partners: ENTERPRISE_AVAILABLE = false; no enterprise/group/partner/API feature-flag rows installed. Existing absence/availability guards remain OFF. No flag changed.
- New release diff contains no migrations, schema changes or new SQL dependencies. Applied migration hashes 0166–0173 match local files and source mirrors byte-for-byte.
- report_pdf_bundle remains absent and server_report_pdf unenabled; existing guarded browser-print compatibility remains. Snapshot proposals are not being activated by this release.
- No audit SQL, 13 checks, math, RLS or golden records changed.

## Conservative release inventory
The publish service reports the site was last published **12:49:02 UTC**, before this task. It does not expose an exact deployed source commit. The most recent completed commit before that timestamp is f73d1ccc; current-code comparison against it gives this conservative inventory (some edits may already have been captured during that earlier publish):

1. Audit Guide direct Anthropic transport with the executive-summary key/active narrative model, official-host refusal, privacy/session/usage guards; this task adds shared export knowledge, upload-state awareness and allowlisted page context.
2. Appeal correspondence Member ID/DOB/individual NPI fields used only for each download; missing/invalid/group values block download; no retained identity; credentialed signer name removes Dr prefix.
3. Appeal PDF tighter page furniture and closing/signature/enclosure grouping; ordinary Summit synthetic letter fits one page, oversized letters retain grouped endings.
4. Email action-specific buttons, security reset links/warning, secure auth sign-in label, absolute public logo URL resolution. Earlier activation/invitation/account-ready copy is retained, not reapplied.
5. Data connections helpful empty-state paragraphs.
6. Tests/project records documenting those changes; no functional model-setting change (historical gateway constant comment only).

Earlier organization filtering, report-display corrections, email redesign/company sender, 12-character form policy, and disabled-enterprise navigation were completed before the reported publish cutoff; they are not claimed as newly pending changes. No reviewed SQL proposal, test fixture, email resend or flag activation will execute simply from publishing this code.

## Checks and limits
- Vitest: **1356 passed, 14 skipped, 0 failed**, 192 files; full suite with 15-second timeout, RUN_STAGING_TESTS=0.
- Bun: **6 passed, 5 skipped, 0 failed**.
- Python: **13 passed, 0 failed**.
- Total: **1375 passed, 19 skipped, 0 failed**. Database/golden integration skips are not passes.
- Harness production builds: latest **build OK at 13:49:12 UTC**. No manual build/typecheck invoked (harness owns both).
- git diff --check passed. Generated Python cache changes restored.
- New outbound-request regression checks verify required/optional report guidance, 12/minimum-6 coverage, formats, progress, upload-closed status, fixed page context and rejection of query-string/private context; direct transport/session/disclosure tests continue passing.
- Synthetic Playwright screen attempts at 390px stayed at the account/root redirect with a blank screen and could not reach chat. No phone/tablet/desktop or genuine signed-in acceptance is claimed from those attempts. This is a fixture/access limitation, not a demonstrated app regression; no guards bypassed or production test records created.
- Genuine app chat, appeal-download readback and actual inbox/Gmail/Outlook remain unverified. Fiza should test the same question and one synthetic appeal download in the signed-in preview before final clearance.

Files touched this task: src/data/uploadHelp.ts, src/routes/api/assistant.ts, src/routes/app.assistant.$threadId.tsx, tests/assistant-direct.test.ts, roadmap.md and this review. SQL to run: **none for these changes**. Secrets needed: **none**.