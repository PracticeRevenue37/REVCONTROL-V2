# November 10 admin results — investigation and fix plan

## Safety and approval

Real uploads are OFF, confirmed by a read-only query. No settings, switches, prompt versions, files, clearances, ledger rows or reports have been changed. Do not publish. Existing engines, 13 checks, calculations and existing access policies remain locked.

Approve this plan before application-code changes. Database changes require a verified backup, complete executable SQL and rollback shown separately, then SQL go. A previously approved reset does not authorize losing state added after its archive.

## Findings and proposed fixes

### 1. Exclusion memory — cause confirmed

The old Maria staff ID was `47ef9ef3`; the new run uses `966d1585`. Both SAM and LEIE matched-record hashes are identical to records already cleared November 4. The live clearance trigger nevertheless requires the same internal subject ID; the grouping key also includes it. Re-uploading the roster therefore defeats remembered decisions.

Replace row-ID-based matching with practice-scoped, normalized person identity and stable list-record identity: SAM number; LEIE normalized name, DOB and exclusion date. Compare available person DOB/NPI conservatively; ambiguous or conflicting identity must require review. Preserve the original reviewer/time and historical decisions. Do not clear Maria, release this run or backfill new decisions automatically.

**SQL:** revised identity helpers, clearance persistence/lookup and review/reversal grouping, with exact original-function rollback. Confirm historical DOB availability before any backfill proposal. Engines unchanged.

### 2. Narrative — saved failure confirmed; success attribution unresolved

Run `8af1b3f4` is QA pending. Report version 1 and its `_narrative` job both store `source=template`, three paragraphs and two `DEPENDENCY_UNAVAILABLE` attempts. The report is not merely failing to display a saved Claude narrative: the stored job output itself was unsuccessful.

The two `ops:ai_narrative:ok` events at 12:59:55 and 13:00:02 UTC have no run/job IDs. They cannot prove success for this report. Current Main code returns unavailable on failure, while retained legacy source contains the exact template/error shape seen here; identify the actual execution path before changing it.

Trace scheduler/worker dispatch, correlate provider outcomes with run and job IDs, and ensure only a validated job-owned narrative is attached. Remove success claims based on unassociated events. Never attach another run's output or alter old report figures. Regeneration of this held report requires a separately authorized queue action, not publication.

### 3. Ledger — reset and idempotency still pending

Live Summit: **817 rows / $46,534.75 identified / $4,253.67 recorded as paid**. Original archive remains **817 ledger rows + 3 events**. Live now has **4 events**, including a November 10 manual change and a later deadline event; archive the new delta before any reset.

Prepare one bounded Summit-only reset/restore transaction with exact row assertions, no report/input deletion and audit logging. Prepare canonical keys and upserts for claim-level findings (practice + claim + line + finding type) and aggregates (practice + finding type + payer + bucket/period). Preserve status/payment history; do not guess missing aggregate dimensions or pair allocations. Propose a Summit publication guard until reset and idempotency acceptance pass, without publishing this report ourselves.

**SQL:** delta archive, bounded reset, canonical identity/upsert and publication guard; restore from original archive plus delta. Show full SQL before applying. Disposable SQL acceptance remains required; shared live data is not a test substitute.

### 4. Partly paid — no payment evidence

The $4,253.67 is a November 10 **manual** `in_progress` event at 09:57:09 UTC against the Bob modifier aggregate. Its ledger row has no claim-line ID and no evidence. It is not an 835 payment link.

Block manual money from payment-proven totals and manual recovered-dollar entry, retaining the event as history. Propose correction of this unsupported paid value through reviewed SQL, or include its correction in the archived reset. Test that a status/target amount cannot become recovered cash; only exact later same-practice payment evidence can.

### 5. Files — zero rows are explained, exact historical manifest absent

Both CSV files were skipped for overlapping X12 data: charge detail chose `claims_837p.txt`, payment detail chose `remittance_835.txt`. Current canonical sources contain **1,429 claims** from the 837, **1,913 remits** from the 835 and **3 roster rows**. The old November 2 ZIP still shows parsed/1,940 rows; its metadata count does not prove all those rows were used by this run.

The run period is **October 1, 2025–September 15, 2026**. It has no sealed selected-file manifest, so a complete exact historical file list cannot be reconstructed honestly from current rows alone. Inventory every remaining input relation and label current-source evidence separately from historical proof. Retain the already approved selected-input exception as a separate SQL package; do not add cosmetic checkboxes that still read all practice data.

`leie_sample.csv` is needs-mapping, with no imported rows and a message that it is not used in the audit. Propose audited soft archival only after checking dependencies; retain storage/history. Reject LEIE-format headers at server ingestion, including ZIP members and explicitly mapped roster uploads, with a fixed reference-only error. Do not block ordinary rosters containing DOB/NPI.

**SQL:** narrowly scoped archival support/action if needed, with restore and dependency checks; no destructive file cascade.

### 6. Retention — empty value explained; fresh-code refusal not yet proved

The retention setting is absent, so the field is genuinely empty. The creation-capable `admin_set_setting` function is installed. Four successful step-up audit entries exist at 12:23–12:25 UTC; no retention-save event or retained server-error entry was found for that window.

The database guard refuses with **42501: “Please verify your identity again.”** unless the calling session is valid and its exact session ID has a proof newer than five minutes. Current Main already asks once for an authenticator-only challenge; the prior overlapping-dialog fix cannot be asserted as the cause of this new observation.

Compare the actual served screen, verification response, subsequent RPC token/session and working flag flow without recording credentials or codes. Add safe stage/code diagnostics and fix only the reproduced mismatch. Never weaken verification or set 90 directly through maintenance tools. Test fresh-code save/readback, cancellation, wrong/expired proof and session mismatch. Genuine final acceptance requires Fiza's own code.

### 7. LEIE — dashboard measures the wrong outcome

Last retained reload: **November 5, 14:28:52 UTC**, failed after approximately **497 ms**, `LEIE_RELOAD_FAILED`, processed rows **0**, no recorded source total. The active list remains the successful November 3 version with **80,583 rows**.

The dashboard's OIG percentage is calculated from `ops:cron_leie` events, not terminal `ref_reload_runs` outcomes. A successful scheduler request is not a successful list activation. Use the same terminal reload source in both views, distinguish last attempt from active-list version, and show unavailable instead of inventing missing failure detail. Preserve the active list; no retry/reload in this task.

### 8. Failed sign-ins — 10 verified; identity is intentionally hashed

Today has **10 `login_failed` security events**. Existing event rows store time, email hash and IP hash, not raw email/IP or per-attempt reason. Raw identities cannot be recovered from these hashes; ten attempts do not necessarily mean ten different people.

Add an admin-only failure table with time, masked known-account identity only where an authorized server-side match is possible, a shortened IP hash labelled as such, and reason unavailable for historical rows. For future failures, propose fixed reason-code recording. Do not expose raw IPs or change the existing hash-only privacy rule. Unmatched emails stay anonymous; no account-existence disclosure in public responses. New capability remains default OFF.

**SQL:** only necessary safe reason metadata and admin read function, exact rollback and role-isolation tests. Never add raw-email/IP logging.

## Files and tests

Expected pages: Admin Reference, Control Center/security details, Data retention; Recovery and upload outcome views only where necessary. Expected backend paths: exclusion SQL helpers; audit worker/narrative outcomes; recovery sync/status/publication; upload parser; admin telemetry; verification diagnostics.

Tests: synthetic exclusion identity/conflict matrix; same-job narrative attachment and failure reporting; canonical ledger cross-run/republish adds zero lines, exact-payment evidence and reset/restore assertions; LEIE-format direct/ZIP rejection and ordinary-roster acceptance; retention fresh/expired/cancelled/session-mismatch verification; terminal reload consistency; admin-only masked failure rows; unchanged reports and all **61 fixed-date golden checks**. Run focused and safe full suites after approved edits. Docker-backed database, isolation and golden acceptance must report blocked if no disposable environment is available.

## Current report

**Fixes applied:** none; investigation and plan only.

**Migrations/data changes:** none. Full SQL/rollback packages still require preparation and separate SQL review; this plan is not executable SQL.

**Tests:** no implementation tests run during this read-only diagnosis. One schema-inspection query failed for a missing GROUP BY and was corrected successfully; no data was changed.

**Files changed:** this plan and the new request entry in roadmap.md. No secrets required for the proposed code changes. Authentic session acceptance and disposable financial/database checks remain unverified.