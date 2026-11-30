# Upload defects — 30 November 2026

## 12:41 follow-up
Fiza explicitly kept the database unchanged and deferred SQL activation to a separately authorized coordinated publish, so the live worker runs matching code. Added standalone transaction/preflight guards, a strictly read-only postcheck, and seven synthetic HTTP regressions proving queued requests do not download/parse files and retain sign-in/tenant refusals. No publication is authorized now.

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
- `tests/sql/role_isolation_matrix.sql`
- `docs/reviews/2026-11-30-upload-queue/{PROPOSED.sql,POSTCHECK.sql,UNDO.sql,RESULT.md}`
- `.lovable/reviews/upload-queue-approval.md`
- `AGENTS.md`, `roadmap.md`

## Safeguards and next step
Read-only checks confirmed `uploads.accept_real=false` and `upload_background_ready()` is absent. No SQL, schema, RLS, upload switches/limits, audit engines, calculations, Summit TEST rows, secrets or publication were changed.

Before activation: fresh backup, explicit approval of proposed SQL/undo, a verified worker destination running the changed code, and disposable database role/concurrency acceptance. Do not install against an old published worker. No new secrets are required. The existing ten-minute per-file deadline remains intact; no new recurring schedule is proposed.