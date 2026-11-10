# Selected files and Start fresh — approval plan

## Goal and safeguards
Each new audit uses only explicitly selected upload data, with a saved file/period record. Archiving or uploading files must not change an existing report, its dollars, or its publication status.

Plan only. No application implementation, database writes, migration application, switch changes, audit runs, or publication. `uploads.accept_real` was checked and is OFF. Existing audit engine SQL, all 13 checks, audit math, existing RLS, theme, and `docs/golden_expected.json` remain locked. Approval of this plan is not approval to apply SQL or enable a feature.

## What exists, and why this needs more than checkboxes
- The Run step currently sends `{}`; the server checks practice-wide files/claims, and `start_audit()` derives dates from all practice claims.
- Engines read shared practice tables. Some inputs use a latest snapshot or historical allowance rather than only run dates. Changing the displayed selection or dates does not exclude earlier data.
- Upload parsing overwrites canonical claims, lines, payments, A/R and fee rows. One surviving `source_file_id` is not a complete history; filtering it cannot recover an older selected file or separate charge and payment sources correctly.
- `safe_file_archival` currently gates the Upload center's archive request and exact-filename/reason confirmation. The reviewed, **unapplied** archival proposal adds soft-delete metadata, preserves bytes/financial records, checks fresh two-step authorization, archives ZIP descendants, and logs the action. This is not a complete Start fresh feature: it does not provide bulk archival, a 30-day admin restore, or selected-only engine inputs. The deployed archival function is not certified by this repository review; do not enable the flag on this evidence.

## 1. Resolve the input boundary first — blocking gate
Inventory the full input/dependency graph for all 13 checks, preparation, data-quality/readiness, repeat-audit checks, scoring and report creation. Produce complete proposed SQL and rollback from current definitions before implementing a working Run selector.

The required target is immutable, selected-file inputs built from retained bytes, not temporary removal/replacement of the practice's shared financial records. Snapshot relevant practice configuration and preserve source identities for appeals/recovery. Unselected upload data must never supply missing payments, fees, A/R or other audit inputs. Missing dependencies must be reported, not borrowed silently.

**Locked-engine limitation:** current engines explicitly read `public` tables. There is no existing run-snapshot binding. If isolation requires changing an engine's SQL, relation binding/search path, or existing RLS, stop and present that exact exception for separate approval; this plan does not authorize it. Running byte-identical engines against a separately isolated database is an alternative requiring hosting, output-identity reconciliation and separate infrastructure approval—not an automatic workaround. Do not recreate the removed demo views or hidden-org workaround.

No claim of a complete selected-only audit until this gate has a proven, approved execution boundary. UI-only changes are not a fix.

## 2. Data selection before Run
After the boundary gate passes:
- Reuse the existing Run step reached from Dashboard and Audits. Group current, successfully processed files into payments (835/payment detail), charges (837/charge detail), A/R and optional reports.
- Show filename, type, upload time, actual data period and checkbox. Derive periods from parsed data; show “Period unavailable” when unknown, never substitute upload date.
- Default to the latest successful upload **batch per group**, including its relevant ZIP members, rather than choosing one arbitrary member. Older current files remain selectable; optional reports stay optional. Explain excluded overlapping sources with existing X12 precedence.
- Require explicit nonempty IDs. Validate tenant ownership, readiness, archive state, source compatibility and required selected-data coverage on the server. Reject missing/invalid selections; never fall back to all files.
- Seal file identities, hashes, display-safe names and effective period atomically before enqueueing. Later uploads, archival or retries cannot change that run's inputs.

## 3. Start fresh and admin restore
- Show a confirmation preview with the exact current file set/counts and active-run warning. Start fresh archives that captured set and ZIP descendants; it never erases storage or financial records.
- Use existing owner permissions, server-side authorization, fresh verification and hash-chained logging. Block conflicting parsing/audit/archival activity so newly arriving files are not accidentally archived.
- Archived files are excluded from future selections and active-upload duplicate checks immediately, while sealed runs and historical reports remain unchanged.
- Admin alone can restore within 30 days of archival, with fresh two-step verification and logging. Reject restore after the deadline, after authorized retention disposal, or when it would create an active identical-content conflict; do not silently replace another file.
- Keep the existing retention eligibility clock/rules. Protect the promised 30-day recovery window before disposal; identify any conflict with existing retention explicitly in the SQL review. Purge remains dry-run only in this task.
- Reuse `safe_file_archival` for the archive action once its server implementation is verified; selected-input enforcement gets its own default-OFF product gate. Respect Plans & limits. Leave all switches untouched.

## 4. Provenance, duplicate checks and historical reports
- Persist exact selected file IDs plus immutable safe display metadata, hashes and periods per run; normalized snapshot provenance must distinguish charge and payment sources and shared records.
- New report payloads carry that saved provenance. Web and PDF use the existing shared typed renderer to show `Data used: <files>, <period>`; sanitize filenames because user-supplied names can contain patient identifiers.
- Existing reports are not recomputed, republished, withdrawn or automatically superseded by Start fresh. If historical provenance cannot be proved, show it as unavailable rather than invent a file list.
- Byte-hash duplicate checks stay practice-scoped and ignore archived/deleted files across direct uploads, binding, server parsing, ZIP children and applicable connector paths. Keep race-safe duplicate protection for current/in-flight files. Compare against all current files, not merely those ticked for this run; deselecting a current file is not archival.
- Re-uploading bytes that exist only in archived files creates a new file ID. Sealed reports continue referring to the original ID.

## Technical scope and proposed SQL register — all unapplied
No executable SQL is authored until the input-boundary gate is resolved. Do not issue a partial metadata migration that suggests selection is enforced.

| Apply order | Proposed objects/change | Risk and post-apply check | Rollback |
|---|---|---|---|
| 1 | Add immutable run/file manifest and source/snapshot relations, linked to `audit_runs` and `files`, with explicit grants, deny-by-default new-table policies and tenant validation | Manifest alone does not isolate engines; verify cross-tenant, dependency closure, snapshot sealing and queued retries | Keep gate OFF; disable new entry points; retain historical manifests/snapshots, no destructive drop |
| 2 | Add verified bulk-archive/admin-restore functions and archive deadline metadata on `files`; extend existing reviewed safety package only where needed | No financial CASCADE, source deletion, report mutation or restoration collision; check 30-day boundaries and active-work races | Restore prior function definitions/ACLs; disable actions; retain metadata and use reviewed admin restore for actual archives |
| 3 | Update `bind_upload_content` and every active-source duplicate query/predicate; handle concurrent uploads | Archived-only duplicate accepted with new ID; active duplicate rejected; ZIP and tenant tests | Restore saved definitions; keep new upload path OFF until restored rules are safe |
| 4 | Add selected-start orchestration and report provenance integration **only after execution-boundary approval** | All stages consume one sealed selected set; no unselected-source reads or late upload contamination; old report hashes unchanged | Disable selected-start gate; restore exact orchestration definitions/ACLs; do not rewrite reports or expose an unsafe legacy fallback |
| 5 | Any retention/restore-window alignment found necessary, with no purge execution | Greatest-clock eligibility retained, 30-day window protected, active work/history respected; dry-run counts only | Restore exact retention function/ACL; keep disposal held |

Before each application: verify a current backup, present complete SQL plus exact rollback, obtain separate SQL go, pass disposable acceptance, then apply once with the next numbered mirror. Existing pending ledger/QA SQL is not included or approved. No new secrets are needed for the planning/non-database slice; isolated execution infrastructure, if required, is a separate dependency.

### Expected files after implementation approval
- `src/pages/portal/Onboarding.tsx` (shared Run step); Dashboard/Audits links only if necessary.
- `src/components/upload/UploadCenter.tsx`, upload checks/source helpers, admin practice Uploads surface.
- Existing start-audit, parser, registry/security and queue preparation code only as needed for the approved input boundary; preserve authentication and error handling.
- Shared report payload type/renderers and report builder for frozen provenance, without changing dollars or historical payloads.
- Reviewed SQL/rollback documents; applied migration/mirror files only after separate SQL go.
- Existing upload/hash/source/financial/golden tests and `tests/sql/role_isolation_matrix.sql`; focused selection/restore tests.

## 5. Acceptance tests
1. Concrete latest-batch defaults by group; missing/unchecked required inputs; optional reports do not block; unknown periods are not fabricated.
2. Cross-practice IDs, archived IDs, direct-request bypass, selection omission, upload/archive/run races and immutable retry inputs.
3. Start fresh preserves bytes, claim/payment/denial/appeal/recovery rows and old report payload hashes. ZIP descendants included; new concurrent files excluded.
4. Admin-only restore: allowed just before 30 days; denied at/after 30 days; non-admin denied; conflict/expired disposal fails safely; hash-chain log verified.
5. Identical archived-file re-upload succeeds with a new ID; active identical bytes fail; renamed files, ZIP members and source precedence retain protections.
6. **Summit golden sequence only in a separate disposable TEST environment:** load synthetic old pack, seal/report baseline, archive old file set, re-upload authoritative synthetic pack, select only new IDs, run the existing queue, verify no old input membership, and compare every golden figure using the fixed as-of date and current 61-check comparator. Preserve `golden_expected.json`, including 130 underpaid lines/$861.02. Compare old payload hashes before/after. Do not use the shared live Summit as a substitute.
7. Per-role SQL isolation matrix, unchanged engine-definition fingerprints/math, source overlap cases, all supported periods and report web/PDF provenance.
8. Existing suite, focused tests, formatting/lint and preview diagnostics; synthetic UI/keyboard/accessibility at 390/1024/1440 in all three themes.

Docker/disposable database, genuine authorized TEST session, fixed-clock/reference fixture and infrastructure-boundary approval are prerequisites for end-to-end acceptance. Intercepted synthetic browser checks verify presentation only—not server isolation. If disposable setup fails, stop database testing; never fall back to live.

## Current report
- Changed: this plan and the task entry in `roadmap.md` only.
- SQL: none applied; existing archival SQL remains unapplied; full selection SQL blocked on the execution-boundary decision above.
- Tests: not run for this plan-only request; read-only source tracing completed and current preview log reports build OK.
- No archived files, uploads, started audits, changed reports, settings/switch changes or publication.
- Awaiting plan approval. Implementation remains bounded by the locked-engine gate and separate backup/SQL approval.