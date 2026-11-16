# AI report summary repair — preview only

## Historical evidence
The two stored calls for run `82b9cfef-e305-486c-a8c9-df2d516f72c4` ended on 12 November at 16:12:05.541 and 16:12:12.328 UTC. Both returned HTTP 200 and exactly 900 output tokens. Their records store transport/usage metadata only: no response body, stop reason or schema-error field path was retained. It is therefore impossible to identify exactly which part of those replies failed. Hitting the old output limit suggests truncation; that historical cause remains unproven.

## Preview repair
- Increased only the report-summary request allowance from 900 to 2,000 tokens; chart requests unchanged.
- Kept the strict named-tool parser, bounded fields, number validator and exact first-paragraph headline check.
- Kept the two-attempt live generation limit and 60-second overall deadline.
- Restored the existing deterministic template with `source: template` and failed-attempt metadata after generation/check failure. The actual pre-change behavior was unavailable/empty, not a template; this difference was disclosed and the restoration approved.
- Shared existing summary instructions and headline normalization with the standalone dry run to avoid different acceptance rules.

Files: `src/lib/ai-output.ts`, `src/backend/fns/run-audit.server.ts`, `tests/narrative-output.test.ts`, `tests/ai-connection.test.ts`, `src/backend/fns/AGENTS.md`, `roadmap.md`, this result and the archived approved plan. Root AGENTS note was refused by the size budget; the fallback rule was replaced in the backend instructions instead.

## Exactly one dry run
Read-only allowlisted aggregate snapshot of Summit Dermatology Partners, confirmed TEST, latest stored report `24eb812e-258a-49d1-a6d2-bb57d7566deb`, run `0f97dcc0-5cfe-46bc-bf2c-06de8bb5227a`, version 1, published 6 November 16:21:47.330 UTC. No newer stored report was selected or invented.

Direct Claude Sonnet 5.5, active narrative prompt version 2; shared request/parser/instructions/number/headline helpers. Exactly one provider request, no preflight or retry. It returned HTTP 200, `stop_reason: tool_use`, 1,307 output tokens in 9.984 seconds. Schema PASS; number check PASS (zero unsupported numbers); headline check PASS ($22,358). A successful reply requiring 1,307 tokens supports raising the old 900-token allowance but does not prove the old replies' precise failure.

### Summary
The audit of Summit Dermatology Partners found a total revenue opportunity of $22,358. The largest area is preventable future denials at $7,988, mainly eligibility and prior authorization problems that can be stopped before claims are sent. Underpayments, where payers paid less than expected, come next at $5,107. Avoidable bundling denials follow at $4,492. These happen when two billed codes are treated as one service because a needed modifier is missing. Old A/R at risk is $2,700, and denied claims that can still be appealed are $2,071. Evaluation and management (E/M) undercoding, meaning visits billed at too low a level, showed $0.

Revenue cycle health shows room for improvement. The denial rate is 13.73% for Blue Cross and 7.63% for Medicare. Days in A/R, the average time to collect payment, is 45.7. The net collection rate, the share of collectible money actually received, is 78.94%. About 21.21% of A/R is over 90 days old, and older balances become harder to collect. Tightening front-end checks and following up on unpaid claims sooner should improve these numbers.

The compliance screen produced 0 critical items, 6 high items, 9 medium items and 0 low items. These are screening results that point to areas worth reviewing. They are not overpayments, findings of wrongdoing or money owed, and they are not included in the revenue opportunity. One example is Dr Bob Lee's 69 code pairs billed without the needed modifier. A short internal review of the high items is a sensible place to start.

### Next steps
1. Work denials within 7 days and appeal the recoverable ones.
2. Scrub code pairs before billing, and add modifier 25 only when a separate E/M visit is documented.
3. Run eligibility checks before every visit, keep a prior authorization log with expiry dates, and follow up weekly on balances over 60 days.

## No-save evidence and checks
The standalone runner never imports or invokes `narrate`, `summaryUsageFetch`, `recordOp`, queue, publication or ledger writers. It uses a read-only aggregate snapshot and native provider fetch. Temporary runner/results are under `/tmp/revlens-summary/`; only this human review record is saved to project docs.

Before/after read-only checks identical:
- Report versions for this run: 1.
- Stored report payload MD5: `ca75bf71175e848fde4ba1d43ff5ffe6`.
- Run ledger snapshot MD5: `7adb52578ca2b95b72f5d3923a385b33`.
- Summary transport records: 2.
- Real uploads: OFF.

Targeted regressions: 35 passed, zero failed. Full offline Vitest suite: 1,200 passed, 14 skipped, zero failed across 173 files. Preview diagnostics: build OK. Tests cover strict replies/truncation/invalid fields, output allowance, numeric rejection, headline omission, labelled fallback and failed-operation attribution.

No SQL, migration, settings, stored reports, ledger changes, QA, activation or publication. Existing secure direct-provider credential used; no new secret needed. Provider usage is chargeable and not reversible. GitHub, separate database integration, other-language suites and published execution were not run. The one successful dry run is not a reliability certification; malformed or oversized replies must still fall back.

## Cross-app follow-up sweep
Rule: accept Claude summaries only after strict schema, number and exact-headline checks; generation failure uses a clearly marked deterministic template, not a claimed AI success. Existing stored reports and permissions remain untouched.

Read these consumers/flows now:
- `run-audit.server.ts`: manual publish/rebuild (`buildAndSave`) and queued generation (`buildNarrative`) both call the shared checked `narrate`; follow the rule for future generations. Publication itself was not invoked.
- `audit-worker.server.ts`: `_narrative` stores the checked result; `_publish` consumes that result. Already stored job results are not rewritten.
- Installed `build_report_payload` and `audit_job_finish`: build deterministic data and chain jobs respectively; neither parses/generates Claude prose. No SQL changed or invoked.
- Admin Control Center `admin-control.server.ts` → `aiSummaryProbe`: found schema-only acceptance without numeric/headline checks. Fixed the probe to reuse the same instructions, normalization and checks; added two regressions for invented numbers and missing total. Connection-only `aiPreflight` remains unchanged. Fixed-code explanatory text now includes NUMBER_CHECK_FAILED. No additional provider call was made.
- Practice/admin report screen `pages/portal/Report.tsx` → `ReportView.tsx` → `Summary.tsx`: renders stored paragraphs and marks non-Claude output “AI summary unavailable”; no generation bypass.
- Print copy `RcmPrintCopy.tsx` → `buildRcmReport` in `report-to-rcm.ts`: retains stored narrative text and the same non-AI warning. Native RCM report screen and `report-pdf-renderer.server.ts` draw the supplied blocks without making AI calls.
- `report-pdf.server.ts`: uses version-bound bundle; missing bundle refuses rather than regenerating narrative. Hosted bundle integration remains unavailable/unverified.
- Installed `report_for_viewer` / `report_free_view`: publication/permission/plan projections of saved payloads. Free projection omits narrative under current plan rules; left unchanged.
- `enterprise-api.server.ts` / installed `enterprise_report_summary` / `enterprise-pdf.ts`: numeric published aggregate DTOs only, not Claude narratives. Left figures and access unchanged.
- `send-email.server.ts`, shared email templates and `crm-sync.server.ts`: do not transport report narrative or invoke summary generation. Left unchanged.
- `demoHearingReport.ts`: supplied fictional report, not a generation flow. Left example data unchanged.

Follow-up changes: only the admin probe and its fixed-code message/tests, in addition to the approved summary repair. No report-page markup/styling was changed; rendering consumers were checked by source, not by signed-in browser. All hosted admin/report/print flows remain unverified.

Final focused summary suite: 37 passed, zero failed. Including isolated email timing suite: 54 passed, zero failed. Initial full suite passed 1,200/14 skipped; after the two additional probe tests the final full run reported 1,201 passed, 14 skipped, **one unrelated failure**: `transactional-email-timing.test.ts`, exact 2-day upload reminder boundary. It passes isolated; its fixture uses unfrozen Date.now at the threshold. Not changed because email timing is outside this request. An intermediate probe-declaration mistake was corrected; all summary regressions then passed. Latest preview diagnostics build OK. Do not claim the final full suite is green.