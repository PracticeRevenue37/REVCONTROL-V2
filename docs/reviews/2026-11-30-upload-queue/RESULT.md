# Upload defects — 30 November 2026

## 13:54 processing-start deadline follow-up
- Root cause: both `upload_fail_overdue()` and `file_processing_guard()` used `coalesce(processing_started_at,created_at)`, so an old upload timestamp could expire work that had only waited in line. The registration trigger also changed new files to `quarantined`, making waiting rows look active.
- The proposal now keeps registered work `uploaded` with `validation_status='quarantined'` until a worker claims it. Claiming starts `processing_started_at`; both active states (`parsing` and `quarantined`) are covered. The timeout and late-completion guard use only that timestamp, never `created_at`.
- `upload_fail_overdue()` selects only `parsing`/`quarantined` rows whose non-NULL processing start is at least ten minutes old. Waiting files and re-queued payments are `uploaded` with `processing_started_at=NULL`; SQL's NULL comparison is not true, so neither can expire while waiting.
- Baseline guards and byte-exact undo now cover `upload_fail_overdue`, `file_processing_guard`, and `quarantine_new_file` as well as both claim functions. The read-only postcheck rejects any return to upload-time fallback. Direct re-read/mapping slot claims retain their existing eligibility and receive a fresh processing start.
- Ten focused synthetic source/integrity regressions pass. Final full Vitest: **206 files, 1,457 passed, 14 skipped, zero failed**; preview build OK. No SQL was applied and nothing was published; actual PostgreSQL execution remains blocked pending a working isolated environment.

## 12:41 follow-up
Fiza explicitly kept the database unchanged and deferred SQL activation to a separately authorized coordinated publish, so the live worker runs matching code. Added standalone transaction/preflight guards, a strictly read-only postcheck, and seven synthetic HTTP regressions proving queued requests do not download/parse files and retain sign-in/tenant refusals. No publication is authorized now.

## 12:51 revised review
- Proposed global reservation cap: three files in different practices, one active file per practice. All reservation entry points share a transaction advisory lock; existing ten-minute deadlines remain unchanged, and claims set their processing start time.
- INSERT and UPDATE use transition tables and statement triggers, not row triggers. Each scheduling pass sends one wake; reserving a slot can wake the next different practice until three are active. Background ZIP children use one bulk INSERT, with duplicate byte hashes also checked within the unstored batch. The parent gate prevents children running before extraction finishes. Removed redundant explicit parser/worker completion wakes.
- Relinking is owned by the status statement trigger, not each background parser call. Charge/unknown/ZIP work precedes payment work; the relink function returns without changing payments while any charge, unknown or archive remains pending. The final charge completion requeues existing payments in one UPDATE. A subsequent new charge batch is a separate relinking wave.
- Apply guards include the exact upload_fail_overdue hash. Undo restores byte-exact function definitions and verifies both claim baseline hashes, the timeout hash and the original audit wake hash before commit.
- Full Vitest: **206 files, 1,450 passed, 14 skipped, zero failed**. A real 835 parser plus the actual payment-writing function replayed two synthetic lines 100 times against an in-memory canonical store: always two remits, $80 paid, one $100 denial and $80 on charge lines. This validates replacement/upsert behaviour, not live database recovery triggers.
- Measured during that full-suite run: 85-member/225 KiB extraction **1,307 ms**; 100-member extraction **1,622 ms** (**16.22 ms/member**). Two-line 835 parsing plus replay: mean **0.124 ms/file**, p95 **0.254 ms**, 100 replays **12.380 ms**. Storage/database calls were mocked; these are NOT hosted throughput numbers or a complete ZIP completion estimate.
- A 100-file ZIP for one practice remains serial. Hosted completion is extraction/storage time + all member parser/database time + worker delivery overhead + any final payment replay wave. The local extraction measurement is about 1.62 seconds; no responsible hosted completion estimate is available before isolated storage/worker measurements.
- Disposable local database setup stopped before initialization because the sandbox lacked the requested non-root service account. No retry or live fallback was attempted. PostgreSQL concurrency, statement-trigger execution, live recovery side effects and transactional postcheck/undo execution remain **blocked/unverified**. No database SQL was applied, and nothing was published.

## Cause and changes
- ZIP extraction previously awaited `processFile` for every member. Charge imports also recursively re-read payment files, making mixed archives increasingly expensive. The installed queue excludes `parent_file_id` members, so simply removing recursion would strand them.
- Prepared extraction-first processing, individual queued member outcomes, deferred payment relinking and a one-file worker. Activation checks the new server-only capability RPC; absent installation preserves legacy behavior. **The ZIP background fix is not activated.**
- Shared CSV aliases now cover `cpt_hcpcs`, `icd10_1`–`icd10_4`, numbered modifiers including `modifier_2`, `denial_group`, `denial_reason_carc`, `remark_codes_rarc`, and `paid_amount`. Separate diagnosis/modifier columns are combined without dropping their values; ambiguous export types still require confirmation.
- XLSX was already excluded from archive extraction, but then sent to `inspectUpload`, which rejects ZIP/Office signatures. The exception was misleadingly labeled a ZIP error. Workbooks now use bounded archive validation plus the Excel reader, including `_rels/.rels`; ordinary ZIP hidden-file behavior remains unchanged. Renamed archives, damaged files, formulas, macros, external relationships and entity declarations remain rejected. Legacy binary XLS support is not expanded.

## Tests
- Final follow-up Vitest: **204 files passed; 1,444 passed, 14 skipped, zero failed**.
- Bun synthetic golden parser and server-boundary tests: **6 passed, zero failed**.
- Nine new synthetic regressions cover exact 225 KiB/85 mixed ZIP members, extraction without inline parsing, damaged-member all-or-nothing validation, all requested headers, code-column preservation, XLSX fee-schedule values, server workbook admission, single background advancement and real RPC failure handling.
- Seven further HTTP regressions cover uploaded/quarantined/parsing queue-only responses, signed-out and cross-practice refusals, and capability/wake failures without inline processing. Combined focused run: 20 passed.
- Preview observability: **build OK**. No manual build/typecheck was run.
- The ZIP timing assertion is an in-memory database/storage test, not a hosted upload benchmark.
- No isolated TEST database configuration was available. Proposed SQL, concurrency, actual storage/worker delivery and a genuine signed-in upload were **not verified**. No live test records were created.

## Files
- `src/backend/fns/parse-file.server.ts`
- `src/backend/fns/upload-worker.server.ts`
- `src/backend/fns/audit-worker.server.ts`
- `src/lib/upload-archive.ts`
- `tests/upload-regressions.test.ts`
- `tests/upload-queue-handler.test.ts`
- `tests/upload-payment-replay.test.ts`, `tests/upload-queue-rollback.test.ts`
- `tests/sql/role_isolation_matrix.sql`
- `docs/reviews/2026-11-30-upload-queue/{PROPOSED.sql,POSTCHECK.sql,UNDO.sql,RESULT.md}`
- `.lovable/reviews/upload-queue-approval.md`
- `AGENTS.md`, `src/backend/fns/AGENTS.md`, `roadmap.md`

## Safeguards and next step
Read-only checks confirmed `uploads.accept_real=false` and `upload_background_ready()` is absent. No SQL, schema, RLS, upload switches/limits, audit engines, calculations, Summit TEST rows, secrets or publication were changed.

Before activation: fresh backup, explicit approval of proposed SQL/undo, a verified worker destination running the changed code, and disposable database role/concurrency acceptance. Do not install against an old published worker. No new secrets are required. The ten-minute deadline remains, but starts only when processing starts; queue waiting never counts. No new recurring schedule is proposed.