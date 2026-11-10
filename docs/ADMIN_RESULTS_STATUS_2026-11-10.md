# November 10 admin results — implemented slice and remaining work

## Verified findings

1. **Exclusions:** Maria's roster ID changed; both new list-record hashes equal already-cleared November 4 hashes. Live trigger and grouping still require internal subject ID. No decision changed. Complete conservative DOB/NPI-aware SQL and historical-identity acceptance remain pending.
2. **Narrative:** both job and report store a failed legacy template, not a successful Claude summary. Success events have no run IDs. Scheduled SQL dispatch targets a fixed deployed app, so unpublished Main fixes do not necessarily execute scheduled jobs. Current Main now attributes narrative outcomes to the run. Actual served worker build and original provider failure cannot be proved from retained data; do not publish or regenerate to conceal this.
3. **Ledger:** still817/$46,534.75. Original817+3 archive unchanged; live4 events/onechangedrow. Complete bounded latest-state reset/restore proposal saved, NOT APPLIED. Canonical upsert/republish acceptance and publication guard are unfinished, blocked by absent disposable database and unresolved aggregate identities. Do not publish the report before acceptance.
4. **Partly paid:** $4,253.67 is a manual in-progress event, not linked payment evidence. No claim-line/evidence on Bob aggregate. Unsupported value remains unchanged pending reviewed correction/reset SQL. Payment-proven total/entry changes need complete shared SQL acceptance; not claimed fixed.
5. **Files:** CSV zero rows are X12 overlap skips. Current canonical sources1429claims/1913remits/3staff, periodOct1 2025–Sep15 2026. No exact historical manifest exists. Main parser now rejects LEIE-format headers before mappings, including its shared ZIP-member path; ordinary DOB/NPI rosters pass. leie_sample remains needs_mapping, not imported; soft archive awaits reviewed lifecycle SQL.
6. **Retention:** key absent, creation routine installed; four proof events but no saved setting. Database refusal42501, message “Please verify your identity again.” Main now preserves HTTP verification code separately from RPC failure and displays it. Synthetic save90 and cancellation pass; genuine account refusal is NOT fixed/proven. Current Main and published screens differ; user must retry preview with their own code and report HTTP code versus42501. No setting set automatically.
7. **LEIE:** last reloadNov5 14:28:52UTC failed497ms/0processed/LEIE_RELOAD_FAILED, activeNov3 list80583retained. Main dashboard uses terminal reload history instead of cron acknowledgements. No reload attempted.
8. **Sign-ins:** tenfailures confirmed, not necessarily tenpeople. New admin table is OFF when flag absent; proposed authenticated admin+session+MFA SQL exposes only shortened email/IP hashes, time and “Not recorded” reason. It cannot recover masked emails/rawIPs from hashes. SQL not applied; capability not enabled. Future fixed reasons and known-account masked lookup not implemented.

## SQL and rollback

- `docs/SUMMIT_LEDGER_RESET_PROPOSED_2026-11-10.sql`: additive service-only latest-state archive and stepped-up bounded reset. Rollback `docs/rollback/2026-11-10_summit_ledger_reset_rollback.sql` restores exact latest817+4 only into empty ledger. No input/report touches. **Not ready to apply until canonical/publication package and disposable tests pass.**
- `docs/ADMIN_FAILED_SIGNINS_PROPOSED_2026-11-10.sql`: hash-only admin read capability, audited; missing flagOFF. Rollback revokes client execution in `docs/rollback/2026-11-10_admin_failed_signins_rollback.sql`. No identity/schema data backfill.
- Exclusion identity, canonical ledger upsert/payment-proof enforcement, file archival and scheduler destination correction: complete executable proposals NOT finished; no placeholder migrations created. Separate SQLgo and verified backup required.
- **Migrations applied: zero. Data writes: zero.** Existing rules/policies/calculations unchanged.

## Validation

- Final safe Vitest: **783passed/4skipped/0failed** (127 files).
- Bun-native parser/client-boundary tests: **6passed/0failed**.
- Initial run had2expectation failures from new optional run attribution plus3wrong-runner suites; fixed assertions and reran native suites correctly. Database golden suite intentionally excluded, not a pass.
- Synthetic retention dialog save/readback90, one fresh code challenge, cancellation,390/1024/1440 and no page errors: PASS. This is isolated mocked UI, not genuine hosted acceptance.
- Focused reference/upload/control tests21passed. Verification/narrative tests included in final suite.
- Changed frontend/test lint0errors/2pre-existing hookwarnings. Preview buildOK. Full legacy lint not rerun; prior46explicit-any remain.
- Docker absent: SQL/reset/restore/role-isolation/61golden and real republish NOT RUN. OFF sign-in table not validated enabled against backend. No tests used live data writes.

## Files and rollback

Application files: `src/lib/reference-upload.ts`, `src/lib/reference-outcomes.ts`, `src/backend/fns/parse-file.server.ts`, `src/backend/fns/admin-control.server.ts`, `src/backend/fns/run-audit.server.ts`, `src/backend/fns/_shared/ops-events.server.ts`, `src/lib/security-client.ts`, `src/components/security/StepUpProvider.tsx`, `src/components/admin/FailedSignIns.tsx`, `src/routes/admin.security.tsx`.

Tests: `tests/admin-result-safeguards.test.ts`, `tests/security-request-errors.test.ts`, `tests/ai-connection.test.ts`. Documentation: SQL/rollback files above, approved plan, this report, backendAGENTS, PROJECT_RECORD, roadmap. Code rollback reverts only this task's additions/edits; no database rollback required because none applied. No secrets added or requested. No switches/publication/prompt/report changes.
