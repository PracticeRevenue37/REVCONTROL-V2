# Item 3 — approved 0185 v2 build

## Applied and preserved
- Fiza confirmed a fresh backup and explicitly approved exact v2 on 1 Dec 2026 at 15:32 UTC. Applied once as `0185_test_only_supplemental_audit_v2.sql`; approved proposal, applied migration and `supabase-source/migrations` mirror are byte-identical. Undo was not executed. Generated schema/types refreshed by the migration tool.
- Live postcheck confirms both new tables exist with RLS; organization/file foreign keys cascade and rejection claim links set NULL. PUBLIC/anon/authenticated cannot execute the private helper; service_role can. Test-only master ON with rollout 0; application worker gate ignores generic rollout and keeps real practices OFF. Register/checklist/guard call the private helper. Original registration uploads_open safeguard remains.
- PHI_SALT is configured and available server-side. No value or derivative was exposed. Supplemental patient and claim-key identifiers use HMAC-SHA256 with organization/entity domain separation. Existing salted claim hashes and canonical matching remain unchanged.
- All 13 checks, existing engine SQL, dollar math, existing RLS, Summit inputs and stored reports are untouched. New report figures remain rules-only and outside AI input. No publication.

## Parser/UI changes
- Rejection code alphabet: letters/digits/*/:/slash/space/hyphen, 1–40 characters. Both IK5*R and IK3*NM1*8 / IK4*9*67 import.
- Explicit code categories win over free text; unknown codes use fixed categories inferred from reason text, otherwise Claim rejected before adjudication. No free-text reason/patient name is stored.
- Spreadsheet Claim IDs are claim-scoped regardless of Source=999; raw 999 remains transaction-scoped. Corrected & Resubmitted is fixed, Open is open; reported days alias used unchanged.
- Actual 277CA acceptance populates accepted_at; no fabricated resubmission date. Applied SQL falls back from reported days to resubmission/rejection and acceptance/rejection.
- Patient bucket duplicates are summed before upsert; negative bucket credits are skipped without netting positive balances and produce `X credit balances excluded`. A credit-only file parses with the warning, not a false empty-template failure. Structural/security/database failures remain explicit.
- Disabled or key-missing auto-detected supplemental files write no evidence and show `Not used - feature not enabled`, with Retry/Match columns hidden. Existing allowed needs_mapping status is used rather than changing schema/status constraints. Server read failures remain errors, not falsely successful processing.

## Actual measured results — local parser and isolated SQL, NOT hosted audit acceptance
`Rejections_Report_ABC_masked.xlsx` was read with the actual application spreadsheet/parser locally (no records imported). Parsed 69 rows with 0 row errors. Identity-free derived fixture and exact applied SQL were tested in a disposable local database.

| Metric | Actual | Expected |
|---|---:|---:|
| Rejected claims | 69 | 69 |
| Open | 11 | 11 |
| Open over 48 hours (isolated SQL) | 11 | 11 |
| Fixed | 58 | 58 |
| Fixed after more than 48 hours | 53 | 53 |
| Average days to fix | 5.78 | 5.78 |
| Rejection rate / 1,147 synthetic submitted claims | 6.02% | 6.02% |
| Eligibility/subscriber | 23 | 23 |
| Provider identification | 20 | 20 |
| Transaction syntax | 18 | 18 |
| Diagnosis | 8 | 8 |

All 27 spreadsheet Source=999 rows remain claim-scoped. Top raw codes and exact long implementation code covered by regressions. Report period must match the file: 2025-12-01 through 2026-11-30. Dates without times have calendar-day precision; no false exact-hour claim.

## Tests
- Full offline Vitest: 218 files passed; 1,608 tests passed, 14 skipped, 0 failed.
- Disposable PostgreSQL: 21 gate/ACL/aggregate/FK-cleanup assertions plus 11 exact target assertions passed (32 total), all rolled back. Two early test-fixture errors were corrected: role-setting is not SET ROLE, and old synthetic claims/incorrect date period skewed the denominator. No live test fallback.
- Synthetic browser: 7 cases at 390/1024/1440 light/dark plus real-org hiding passed; verified disabled label and no Retry/Match columns, templates and unchanged sample report/criteria. Screenshots inspected, direct status-chip image confirmed. These are UI fixtures, not live data acceptance.
- Latest Preview build OK; migration diff check and both exact mirrors passed. Full hosted role-isolation matrix was extended but not executed; disposable helper/table ACL probes were executed.

## Genuine Preview acceptance — pending Fiza
- Minted requester session restores but the app's security_active_sessions returns 403; page stays Loading. No session/role/tenant check bypass was attempted.
- Fiza answered at 15:42 UTC that she will upload the masked file/start the audit through her normal Preview session. Latest readback found zero Az Family Health rejection events and no masked rejection upload, so no new hosted audit is claimed.
- Wait for that upload/new run, then verify saved report actuals and all categories. Do not publish before the persisted figures match. No new audit was started by the agent.
- 0186 and all eight change requests remain held until Sir Tauseef approves; no implementation or SQL from them was included.

## Changed scope
- Exact applied migration/mirror/journal/snapshot and generated types.
- Parser: src/backend/fns/parse-file.server.ts; rules/types: src/lib/supplemental-audit.ts.
- Disabled/credit display: src/components/upload/YourFilesList.tsx, src/lib/upload-files-view.ts.
- Tests: supplemental-audit, supplemental-ingestion, upload-files-view, SQL supplemental/role matrix, identity-free synthetic fixture.
- Architecture note in src/lib/AGENTS.md; roadmap and project record.

**Release status:** implementation and offline acceptance complete; genuine Az Preview upload/new audit readback pending. Unpublished.
