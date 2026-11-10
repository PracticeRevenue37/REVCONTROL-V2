# QA bug list — investigation and controlled fixes

## Approval boundary

Cover all 20 uploaded items, with high-priority blockers first. Real uploads are OFF (read-only check returned false), so planning in Main is permitted. Wait for Fiza's **go** before application edits or active tests.

Keep switches unchanged; do not enable any feature or publish. Preserve engine SQL, all 13 checks, audit math, existing RLS and Summit golden 130 lines / $861.02. Preserve colors, fonts, spacing, shared controls and all themes.

Approval of this plan is not permission to change database settings, delete rows, modify existing RLS, run an audit or enable an AI-test switch. Those steps require their own review/authorization.

## 1. Diagnose high-priority blockers (items 1–6)

- **Missing payment uploads:** trace both filenames through file metadata, ZIP children, content hashes, storage and payment provenance. Distinguish hidden/retained, failed and truly missing files. Correct duplicate checks at browser and server boundaries so unavailable copies do not permanently block a safe re-upload; retain tenant isolation, content validation, source precedence and one-file queue. Do not remove a retained source or reprocess Summit automatically.
- **Repeated recovery lines:** identify duplicate logical claim/finding identities across runs and republications. Propose idempotent synchronization using existing ledger/evidence records, preserving payment history and immutable report totals. Aggregate findings without trustworthy stable identity must fail closed, not be merged by title or amount. List existing duplicate groups and a reversible cleanup proposal; delete nothing without separate OK.
- **Retention:** identify the value the actual deletion job reads. Propose one authoritative **90-day** setting for the job and both settings screens. Explain any existing overdue records before activation; do not trigger a purge or change client-retention rules by assumption.
- **AI health:** trace both cards and make them consume one truthful shared result, distinguishing last success from current connectivity. After authorized access, run exactly one synthetic non-patient report-summary check with the vaulted key; report response/health rather than infer success from configuration. Preserve queues, backoff and disclosure guards; stop if this requires enabling a switch or another unapproved action.
- **Tier 2 notes/status:** reproduce TXT/DOCX ZIP intake through the actual serving path, not only helper tests; preserve malware checks and per-file reasons. Waiting-for-notes reports say **Upload your chart notes**, linking to that run's sample page. Reconfirm the eligible request before recommending re-upload; no automatic review start.
- **Missing appeals:** investigate the four historical appeals, current filters, plan/publication gates, permissions and source links. Report what exists, what disappeared and available evidence **before changing anything**.

## 2. Report accuracy and access (items 7–10, 13–15, 17, 20)

- Unknown and other-practice report IDs show the same safe **Report not found** state without leaking existence or rendering objects.
- Reconciliation displays stored report and ledger values accurately; actual mismatches are not called line rounding. Standardize **Estimate** for the same figure across practice/admin/web/PDF/CSV without recalculating it.
- Investigate direct access to unpublished versions. Show exact SQL and affected access paths first. Existing RLS is locked, so remediation requires Fiza's explicit exception, fresh backup and separate SQL go. Limit direct practice reads to the current published version while separately reviewing the existing controlled history flow; never expose drafts or withdrawn reports.
- Pin the golden harness clock to the authoritative fixture as-of date using the disposable test environment only; do not change production engines, fixture dollars or appeal rules.
- Derive **Partial – a check failed** from real check outcomes, not a $0 amount; successful zero-opportunity audits remain complete.
- Locate both view-log writers and remove duplicate emission at its source without skipping legitimate PHI views/downloads or weakening append-only logs.
- Enforce two-step verification server-side before owner API-key creation; show the existing enrollment/verification remedy. Hide **Include test practices** and **Groups & partners** from ordinary practices while retaining separately authorized enterprise roles.
- With fewer than six months of history, show **Not enough history yet**; retain valid target alerts and do not alter anomaly calculations.

## 3. Reference reload and test hygiene (items 11–12, 16, 18–19)

- List exact Summit test payer rows and dependent counts first. Propose cleanup only if golden inputs/totals remain intact; uncertain dependencies block removal.
- Diagnose **LEIE_RELOAD_FAILED** using fixed-code logs, reload history and staged worker state. Fix the responsible non-engine path; retain bounded queued processing and atomic activation, never swap in partial reference data. A live reload requires separate permission.
- Explain the empty laterality setting and provide sourced specialty-specific CPT guidance for coding-lead approval. Do not invent or apply a code list, or change the locked check.
- Update homepage screening wording to **OIG and SAM.gov**.
- Verify the exact **QA tester** organization before proposing its audited TEST designation; no guessed identity or database write without approval.

## Technical scope

Reuse existing pages/components: `UploadCenter`, portal `Report`, shared report sections/print view, `RecoveryLedger`, `AppealsWorkbench`, Admin dashboard/EngineSettings/AdvancedSettings, practice Settings/navigation/alerts and public Home. Existing route wrappers remain; changed content routes retain unique REVLENS metadata.

Investigate existing tables: `files`, `upload_batches`, `remits`, `claims`, `claim_lines`, `findings`, `audit_runs`, `engine_jobs`, `reports`, `recovery_ledger`, `recovery_events`, `appeals`, `appeal_status_events`, `engine_settings`, `ref_datasets`, `ref_reload_runs`, LEIE staging tables, `audit_log`, `organizations`, `payers`, organization API-key/session-proof tables. **No new tables planned.** Shared helpers/types/exports are changed only where the diagnosed fix requires it.

Do not create a migration until full SQL is reviewed. List every proposed/applied migration and touched object. Database work requires backup confirmation and a separate go; cleanup approvals remain distinct. New durable keys/grants or restrictive publication rules need disposable all-role isolation and golden verification before any shared-backend application.

## Tests and acceptance

- Add one meaningful synthetic regression per diagnosed behavior/rule; do not test copy or styling snapshots. Cover browser/server duplicate checks, cross-run/republish ledger idempotency and evidence retention, 90-day source selection, shared AI failure/success, ZIP safe TXT/DOCX and dangerous content, pending-note status, missing/foreign reports, discrepancy classification, report permissions, fixed-date golden results, partial-versus-zero audits, one view event, owner two-step denial, menu authorization and insufficient history.
- Investigation-only items receive evidence reports, not invented fixes/tests. Apply cleanup only after separately approved counts/SQL and preservation assertions.
- Run full local Vitest, Bun parser/server-boundary, Python and SFTP Node suites; report pass/fail/skipped separately. Run disposable migration/RLS/tenant-isolation/golden tests and negative controls only on a verified isolated target. Never retarget them to shared Summit; if unavailable, mark blocked and stop the affected database work.
- Check changed screens at 390/1024/1440 in light/dark/system and keyboard accessibility. Synthetic intercepted checks are labeled synthetic; authentic signed-in acceptance needs Fiza's valid session or an isolated staging session.
- Deliver a 20-item tested/waiting/blocked checklist, exact files/migrations/SQL, proposed cleanup lists, AI result and remaining risks. No publishing or switch changes.

## Current limitations

This is a plan, not a verified diagnosis. No fixes or active tests have run for this upload. Previously recorded disposable database/staging access was unavailable; recheck safely after go, never substitute the live backend. Item 9 conflicts with the standing RLS lock and previous version-history requirements, requiring explicit separate approval.
