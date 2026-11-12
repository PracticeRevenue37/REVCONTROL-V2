# Read-only status and plans — 12 November 2026

Review clock: Fiza's message09:22UTC, live catalog/aggregate reads09:23–09:26UTC. Documentation only. No SQL executed except SELECT, no app code/settings/flags/migrations, reload, audit, activation or publication changed. Uploads verified OFF; retention.prospect_days=90. No secret values, patient rows or financial row snapshots exported.

## 1. Ledger item8

| Step | Current evidence | Remaining |
|---|---|---|
| 1 Archive | Applied: ledger_archive_20261110 holds817 ledger +3 recovery events | Preserve untouched; not a latest-state restore source |
| 2 Idempotent identity | Not applied: recovery_canonical_key and summit_ledger_reset_snapshot absent; recovery_sync_run md5 a09f01a1d6628d8bd8ddacff16330498 unchanged | Practice+claim+line+type; practice+engine/category+provider for non-line items. No title/run-ID identity |
| 2 Reset | Live817 lines / $46,534.75, SIX recovery events | About799/$14,250 is requested expectation, NOT verified projection. Rebuild only from proven sources; never assign an expected dollar total |
| 3 Exclusion memory | Existing clearances include subject_id plus person hash/full record hash; reimport with a new subject_id doesn't inherit | Identity memory with same-name/no-NPI safeguard; existing pending checks not silently changed |
| 4 Release | Audit8af1b3f4-387b-410a-bc96-a096a0116e54 is qa_pending; its report31f488e5-1a18-4c81-af4d-ccdf88b9dfa5 has NULL published_at and hold 'Exclusion list match waiting for admin review' | Two possible matches still unreviewed, one LEIE and one SAM. Two other possible matches already cleared. Release through existing reviewed path only after every hold clears; no direct published_at update |

**Important stale proposals:** earlier SQL expected FOUR events; current SIX means those guards must fail. Original archive has only THREE events: undo from it loses three subsequent events. Eighteen non-line ledger rows:12 NCCI rows have provider_id, SIX aged-A/R findings have NONE. Earlier title-prefix key was not the requested provider identity. The new draft refuses missing provider identities rather than inventing them or merging all NULL providers. Provider identity and aggregate source overlap must be resolved before complete runnable reset/rebuild SQL can be approved. Current requested799/$14,250 cannot be promised.

### Remaining files and exact undo
- `ledger-remaining-schema.proposed.sql`: full revised schema/function draft; unchanged dollar formulas, new strict line/provider keys, existing identified-only updates, service-only snapshot. **BLOCKED** on six provider-less aged-A/R rows and lossless provenance/payment manifest. Not ready to apply.
- `ledger-reset.proposed.sql`: reviewed admin/fresh identity snapshot/reset draft updated to six-event baseline. Does not rebuild or invoke anything. Requires the snapshot schema; new source manifest, golden-only reupload/newrun and rollback rehearsal precede execution.
- `ledger-earlier-proposal.sql`: full earlier proposal for comparison only; stale four-event guards/title key/oldrun rebuild are explicitly unsafe.
- `exclusion-identity.proposed.sql`: full identity-memory proposal, strict no-NPI cross-row safeguard and collision checks; new provider/staff with missing NPI does NOT inherit clearance by name. Same original subject may inherit only when uniquely named. Existing engines and review functions unchanged.
- `exclusion-earlier-proposal.sql`: full historical version retained for diff.
- `ledger-live-definition-undo.sql`: rebuilt directly from LIVE function definitions/owners/ACLs, not old migration0041. Covers recovery_sync_run, clearance trigger function, match/person hashes and both admin-review functions.
- `ledger-data-undo.proposed.sql`: rebuilt CURRENT817/$46,534.75/SIX-events restore with latest reset snapshot, approved post-change hash, admin/fresh verification, transaction locks, and appended log. It requires application-time snapshot; cannot use original817+3 archive. Preserves audit history and refuses concurrent changes.
- `exclusion-additions-undo.sql`: restore captured trigger function, remove only new triggers, revoke helpers, retain/deprecate identity columns/data. New approvals/history never erased.
- `live-definitions.json`:13 live routine definitions/fingerprints/owners/ACLs. No token values.

**Acceptance before release:** synthetic/disposable idempotency (second sync adds0 physical lines), distinct practice/claim/line/type/provider, provider-less aggregates refuse, all six events/payment references/status preserved, same-name/no-NPI reimport not auto-cleared, category reconciliation not equality to report's annualized total, all13 engines/golden130/$861.02 unchanged, old published payloads unchanged. Actual financial reconstruction/acceptance is not run. No executable report-release SQL supplied while matches remain pending.

## 2. Duplicate upload check

Truly hard-deleted file rows do not block reupload: `bind_upload_content()` searches only files in uploaded/quarantined/parsing/parsed/needs_mapping states. Failed/deleted-status rows aren't searched. ZIP checks use same active-state filter plus `activeUpload()`. No independent retained-content tombstone exists in this check.

BUT current files table has NO deleted_at column; safe archival proposal remains unapplied. Merely missing storage, hidden UI, deleted canonical payment data or renamed filename does NOT remove an active hashed file record. Summit currently has ONE parsed835 record with an active hash (and1913 remit rows). Reupload of those identical835 bytes will still say 'Same file already uploaded' while that active record exists. Other historical835s whose file rows really were deleted are eligible. We did not inspect uploaded bytes or assume all835s share that hash.

BAA re-acceptance does not reset hashes. After the new BAA rollout, retain financial evidence and archive/replace only the explicitly approved source through a safe approved path; do not delete remits/events or bypass hashes. Uploads remain OFF, so BAA alone is not permission to reopen upload intake. No reupload/removal test run on Summit.

Evidence: live bind_upload_content fingerprint785fa175dfce08064ebedb013509a2b7; `src/backend/fns/parse-file.server.ts:1745–1757`; `src/lib/upload-checks.ts`; files catalog and safe counts. Existing synthetic duplicate test was read, not rerun.

## 3. Cron token item34

See `cron-plan.md` and `cron-rotation.proposed.sql`: job6 is still managed `/api/public/jobs/monitoring-monthly`, third of month06:00UTC. Private `call_app_job()` route already exists, but its dispatch lacks monitoring-monthly. Proposed code adds same runMonthlyMonitoring call AFTER private-token verification, then retires old route in coordinated publication.

**Conversion is not executable with the available supported schedule tools:** managed schedule update keeps managed auth; manual HTTP scheduling SQL is prohibited. A supported conversion to the requested SQL-only callback must be available first. No forbidden raw schedule command or fake undo generated. Rotation is a privileged guarded data statement, not schema migration; affects every private-token cron job. Recover by forward rotation, never restore a retired token. No token fetched/rotated and no jobs changed.

## 4. Retention purge dry run item7

**No migration needed** for standalone SELECT-only inventory, saved in `retention-dry-run.sql`. Prospects only; exclude clients/internal/TEST, already-purged practices and active work;90 days after greatest(last release,last upload), raw-file/note and financial-preservation counts. Equivalent scalar eligibility read at09:25 found **0 due prospects**; detailed file/storage inventory not executed.

`daily-jobs.server.ts:216–229` purge() still logs retention_held_financial_review and returns held BEFORE storage/row deletion or report redaction; hourly calls remain17 minutes past each hour. The deployed code version was not independently inspected. Live retention_due still reads obsolete retention.days_after_release with90 fallback; screen/setting uses retention.prospect_days=90. Optional alignment migration is `retention-selector-alignment.proposed.sql`, exact undo `retention-live-definition-undo.sql`. This is not required to run the explicit90 SELECT inventory. If an Admin dry-run button is later requested, reuse authenticated service with admin+fresh verification and count-only output; never call purge_org_phi. All purge enablement remains held.

## 5. Idle timeout item44 and owner two-step item9

See `security-plan.md`, `idle-timeout.proposed.sql`, `owner-mfa.proposed.sql`, `security-live-definition-undo.sql`, `security-additions-undo.sql`.

- Idle: browser15min staff/60min practice; server enforces12h/revocations but NOT idle. Durable same-session activity table + shared predicate migration needed; no sweeper. No background-poll/refresh activity, expired sessions cannot revive. Paired rollout may require fresh login.
- Owner API keys: existing signed-aal2 +fresh step-up check exists, but Enterprise intentionally503 and key writer lacks service EXECUTE; not operational. No permission/feature changes proposed as part of this review.
- Exports: current fresh step-up may be password, so owner TOTP requirement is inconsistent. Cached Recovery/quality exports lack new server export authorization. Add targeted same-session/five-minute MFA guard and authorized export DTOs, retaining tenant/role gates and logging. Additive helper/one exact installed export change shown; final complete export SQL awaits full caller captures, not claimed ready.
- Cached/on-screen content can still be saved/printed by browser tools; app controls cannot revoke material already delivered. This limits any absolute export-prevention promise.

## Verification / risks

Read-only catalog/function/ACL/schedule metadata and aggregate counts only. No suite, SQL rehearsal, browser sign-in, real audit, Claude call, storage mutation, reload or publication. Tests for planned changes are listed, **not passed**. Three initial SELECTs had wrong syntax/column naming; corrected reads succeeded. Calling service-only retention_due as read connection was refused; used equivalent SELECT predicate without impersonation. No mutation from any failed read.

Saved here only; existing proposals and app files untouched. Current docs are review drafts; financial identity completion, disposable SQL acceptance and supported cron conversion remain blockers. Recapture definitions, current rows/events/reference manifests and fresh backup before separately approved execution. No completed review or dollar amount changed.
