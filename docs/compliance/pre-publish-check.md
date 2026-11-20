# RevControl pre-publish check

20 November 2026. **No publication performed.** Real uploads OFF; no test email, AI call, new test practice/run or report publication executed. The backup timestamp supplied by Fiza is 20 November **15:34:51 UTC**; the final-push alerts migration is later than this snapshot.

## Published baseline and full change list

Best available recorded checkpoint: **c625fd7ba4505e1bf6448fae02ac2d385c629fab**, 10 November “Published compliance and checks.” The exact artifact currently served by the published site cannot be independently matched to this commit from available deployment evidence. Therefore this is a checkpoint comparison, not a guaranteed exact deployed diff.

Full app/package/CI changed-path list: `docs/reviews/2026-11-20-final-push/changed-paths.txt` (246 paths at capture). It includes paths changed by earlier turns as well as this final push. Generated database types, tests, docs and migrations are not all new shipping UI behavior.

| Workstream since checkpoint | Effect and limit |
|---|---|
| BAA/signing/delivery | Current-version acceptance, Unicode rendering, recorded-hash attachment verification and immutable stored PDFs; published signed evidence never regenerated |
| Chart review/AI | Bounded transport/output validation, patient-status handling, v4 path and usage/cost reporting; no prompt promotion or new AI call from publication itself |
| Reports/PDF/exports | Shared covers, truthful allowance/period/annualized labels, cents/count fixes and browser-print compatibility; no engine arithmetic rerun; server PDF needs approved snapshot bundle |
| Appeals | Reviewer-only access, deadlines/good-cause/contact validation and PDF envelope changes; access SQL already applied; query optimization remains pending |
| Upload/reference handling | Header/sentinel/content/ZIP/PM detection and timeout diagnostics; cannot imply a reference reload or open upload permission |
| Authentication/admin | Session/MFA/step-up handling, safer sign-out, report-view dedupe, coder navigation/server restriction, Control Center and settings fixes; genuine role acceptance remains incomplete |
| Recovery | Superseded label/read-only history and active-only UI/export helper; actual ledger supersession/statistics/sync SQL still unapplied |
| Monitoring/contracts/extras | Ordered/error-aware Trends, selected-practice feature gates, default-OFF Education, incomplete contract-export refusal; Complete monitoring/full export SQL acceptance still pending |
| Enterprise/disabled features | Quarantine/disabled surfaces and no needless brand/API requests; Autopilot, billing, API/enterprise and Status remain OFF; do not enable by publishing |
| Booking/help/Audit Guide | Signed-in booking, shared templates, draft help guides/checklists, greeting/launcher/chat presentation; provider/normal-account journey acceptance unverified |
| Rebrand/sidebar/public UI | RevControl supplied logo/favicon, corrected logo sizes, sidebar scroll/hover/focus, public navigation/timeline/Security/calculator polish and below-fold effects; formulas unchanged |
| Final alerts v2 | 0168 applied live and read back; nine legacy job kinds plus queue/upload notices retained. Preview server callers use scoped v2 caps, unchanged engine emitters and default-OFF extended alerts; published callers remain old until publish |
| Final sender/support | Paubox option with fixed RevControl/info sender, secure-key request, acceptance checks and Gmail pre-verification fallback; operational support updated, legal contacts preserved. Key declined, delivery/activation unverified |
| Compliance/repository | Six counsel drafts, migration/restore/opening runbook, per-step live-test blockers, applied mirrors and regression coverage; documents are not adoption, execution or HIPAA certification |

## Applied changes and pending dependencies

- Organizations access guard **0167** is applied/readback-verified from the prior task; genuine coder/admin/sales database requests still need normal sessions.
- Appeals access/revokes are documented applied; distinct Appeals timeout SQL is **unapplied**.
- Admin alerts **0168** applied in this task; mirror matches bytes, legacy feed hash unchanged, three timestamps/five triggers installed, new function ACLs owner/service-only, one install activity record. Live feed UI and delivery remain unverified.
- **Ledger v2:** `docs/reviews/2026-11-20-ledger-supersession/v2/fix.sql`/`undo.sql`, unapplied. UI can label superseded rows but cannot produce supersession or correct live totals without this proposal's approved execution.
- **Frozen appendix/server PDF:** saved snapshot proposal unapplied; `server_report_pdf` stays OFF. Existing browser print remains the working path; explicit missing-snapshot fallback does not bypass auth/log refusals. No genuine Summit PDF save performed today.
- **Monitoring Complete+legacy alias:** `docs/reviews/2026-11-20-extra-feature-acceptance/monitoring-fix.sql`/undo, unapplied. Dispatcher/schedule compatibility must also be reviewed before publication; old monthly scheduler must not target a removed route or double-dispatch.
- **Full contract export:** saved full-export RPC/undo unapplied; preview refuses incomplete capped exports rather than silently producing partial results.
- **Elevated grants:** `docs/reviews/2026-11-20-elevated-grants/` proposal/undo, unapplied; 113-table inventory is not a completed revoke.
- **Appeals performance:** `docs/reviews/2026-11-20-appeals-timeout/` SQL/undo unapplied; proposed speedup/equivalence not measured.
- **Other held scope:** locality/import, financial-preserving retention/deletion, wake/sign-out and setup proposals remain separate approvals. Publication is not authority to run any of them.

No pending proposal other than explicitly approved alerts v2 was applied by this request. Nothing switched on for real practices.

## Final checks actually executed

| Check | Result | Time/evidence |
|---|---|---|
| Full Vitest | **1,274 passed, 14 skipped, 0 failed**, 185 files | 9.75 seconds; rerun after one stale old-support assertion failed and was updated |
| Bun parser/client-boundary suites | **6 passed, 5 skipped, 0 failed** | 463 ms; hosted golden tests skipped |
| Offline Python | **13 passed, 0 failed** | 0.021 seconds |
| Combined offline | **1,293 passed, 19 skipped, 0 failed** | Skips are not DB/RLS/hosted acceptance |
| Public synthetic browser | **PASS** | Report/support/overflow at 390/1024/1440; homepage logo/meta; preserved Privacy/Terms legal contact; zero page runtime errors |
| Preview build | **OK** | Latest observed harness entry 20 November 16:51:49 UTC; no manual app build/typecheck |
| Prompt/readback | **PASS** | Chart-review **v4 active**; no active v5 returned; narrative v2 active |
| Upload/readback | **PASS** | `uploads.accept_real=false` before/after installation and final read |
| Migration mirror/access | **PASS** | 0168 byte parity; seven new functions owner/service-only; unchanged legacy function MD5 cc2839afef94f540eb27f3d2819f0322 |
| Admin feed visible parity | **BLOCKED** | Protected function execution refused by restricted tool; no genuine signed-in Admin screenshot/readback |
| Live 20-run/A/B/C/roles/upload timing | **BLOCKED / NOT RUN** | Saved plans lack executable guaranteed cleanup; upload/session/outbound/hold gates unresolved; no artifacts created |
| Paubox delivery | **BLOCKED / NOT RUN** | Secure key form declined; account/domain/inbox/Auth mail unverified; Gmail remains current selection |

Offline runs were local; the GitHub job separately enforces network isolation. No typecheck was manually run; latest harness build was checked. No fresh full axe or authenticated desktop/mobile acceptance was performed in this turn; prior accessibility results are historical.

## Legal and configuration exclusions

Current/historical BAA, Terms, Privacy and report disclaimer prose were not changed. `Legal.tsx` now pins its pre-existing legal support contact so the operational contact update cannot silently change counsel text. Signed PDFs/payloads and internal storage/event/CSS/probe identifiers are untouched. Existing bare Gmail team recipient is retained and was not used for today's tests. Hosted Auth templates/from settings are not source-verified.

**Release blockers are not cleared by the green preview:** genuine Admin parity; safe live load/journeys/roles; Paubox/domain/inbox and Auth mail; required selected SQL dependencies; approved production runtime/vendor/High Compliance/restore/training/retention gates. Fiza retains the separate decision to publish or open production uploads.