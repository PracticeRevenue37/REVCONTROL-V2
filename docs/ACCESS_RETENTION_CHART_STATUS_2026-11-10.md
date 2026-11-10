# Approved follow-up — 10 November 2026

## A. Revised report access — proposed, not applied

Full SQL: `docs/ACCESS_RETENTION_REVISED_2026-11-10.sql`, groups 1–4. Original current-only policy is not used.

- `can_see_phi` calls `is_member` and excludes sales. It **does not exclude practice_member**: same-practice owner and member satisfy normal membership; admin membership requires existing staff assurance. Neither predicate is changed.
- Existing supersession sets both `unpublished_at` and `superseded_at`. Nine rows currently have both; two reports are held. The existing unpublish function cannot withdraw an already-superseded row because it requires `unpublished_at IS NULL`.
- Proposed `withdrawn_at` therefore distinguishes explicit correction withdrawal from ordinary supersession. Known marker-only withdrawals can be backfilled, but old supersession while history was OFF also lacks `superseded_at`; inspect its audit trail before application rather than guessing. No such marker-only rows currently exist.
- Viewer/history keep existing authentication and Free trimming. Normally superseded releases remain in history; explicit withdrawals and report/run holds are blocked. Current withdrawal does not silently fall back to an older version.
- Admin operational raw access remains governed by existing policies; admin viewer/history output excludes withdrawn/held reports like practice-facing output. Other practices remain denied. The narrow definer helper avoids exposing the server-only hold function.

### Required transactional role tests (NOT RUN)

| Role | Current | Superseded history | Withdrawn viewer/history | Held viewer/history |
|---|---|---|---|---|
| Same-practice owner | Allow, Free trim preserved | Allow with history flag | Deny | Deny |
| Same-practice member | Allow, Free trim preserved | Allow with history flag | Deny | Deny |
| Admin with valid staff session | Allow | Allow with history flag | Deny via viewer; operational raw access retained | Deny via viewer; review access retained |
| Other practice | Deny | Deny | Deny | Deny |

Run with synthetic report rows, genuine session-bound role fixtures and negative controls inside the approved transaction; also assert invalid session/anonymous denial, no raw Free bypass, latest-withdrawal no fallback and unchanged payload hashes. Creating report rows fires recovery/email/conversion/webhook triggers; **do not insert live rehearsal rows until transactional trigger side effects are proven bounded**. Local truth-table tests would not certify real RLS. The conditional RLS exception is not exercised yet.

## B. Retention — current definition and dry run

The exact current function is in `docs/rollback/2026-11-10_access_retention_snapshot.sql` and its JSON ACL snapshot. It selects non-internal organizations with files and `max(reports.published_at)` older than `get_setting('retention.days_after_release',180)`. It currently does not exclude clients/TEST or handle no-report uploads.

At **2026-11-10 10:21:38.214904 UTC**, SELECT-only comparison:

| Definition | Eligible non-TEST practices | Eligible TEST practices | Total |
|---|---:|---:|---:|
| Current, effective 180 days | 0 | 0 | 0 |
| Proposed, explicit 90 days | 0 | 0 (excluded) | 0 |

No eligible TEST names to list. `retention.days_after_release` is absent; legacy `retention.prospect_days=90` exists but does not drive this function. Proposed groups 5–7 exclude clients/internal/TEST/already-purged practices and hold active audit/file work. Release clock uses the last recorded release even if later withdrawn, so correction cannot erase its history; no release uses last upload. Pre-submission files use the same exclusions and practice clock plus their own minimum age.

Both Admin retention screens already query **that same canonical key**; no screen change needed. Missing configuration stays explicitly unavailable pending approved SQL. Purge stays held in preview, but deployed maintenance must be verified held before the new setting is applied: not publishing means preview guards alone are not proof.

## C. Chart output and candidate

- Added the full strict schema to chart requests and a single explicit fresh-evaluation repair after invalid JSON/schema/encounter identity. Invalid response bodies are not echoed. A second invalid response records fixed `SCHEMA_INVALID` and follows existing manual-coder/unavailable flow. Auth/disclosure/transport errors are not treated as output-repair requests; existing worker backoff/preflight remains.
- Inactive v4 SQL is proposed in `docs/CHART_V4_PROPOSED_2026-11-10.sql`. It copies v1 byte-for-byte, checks MD5 `c348e27814ea6f9c616e9f44cf29d25f`, uses `claude-sonnet-5-5`, logs creation and requires fresh admin step-up. **v4 has not been inserted or promoted**. Existing v1 active uses 4.5; v2 inactive uses 5.5; v3 inactive uses 4.5.
- **Regression blocked:** authoritative `docs/golden_expected.json` has no `tier2_planted` field. Generator creates those lists only in `generated_answers.json`; changing the authoritative golden expectations was not authorized. Existing 20-note fixture has zero unsupported billed modifier-25 positive cases, so it cannot certify requested recall. No replacement labels invented and no AI calls made.
- Requested v1/v4 precision, recall, cost and p95: **unavailable**. Earlier v1 partial run is not a completed comparison and is not reused as certification. Choose the authoritative generator-derived Tier 2 planted manifest before running direct-Anthropic synthetic comparison; no report republish.
- Current saved official lifecycle evidence gives 4.5 retirement **30 November 2026**; 5.5 exact retirement unannounced, not sooner than 28 September 2027. Do not confuse it with gateway Sonnet 5's June bound.

## D/E and rollback

Canonical merge plan: `docs/CANONICAL_RECOVERY_PLAN_2026-11-10.md`; after-value blocked by provenance, no merge.

Existing report header already stacks title above wrapping buttons. Isolated existing-component screenshots passed 390/1024/1440 × light/dark/system (9 checks); no new layout or shared-style diff was needed. This is not authenticated full-report/PDF acceptance.

Eight current routine definitions and ACLs captured; application rollback companion is separate. Re-capture before any future application. Policy/helper rollback restores original routines first, removes only the new policy/helper, retains the additive withdrawal-history column, and restores the absent canonical setting state with audit logging. No migration applied.

## Tests and files

Focused chart tests: **28 passed**. Correctly split full local runners: **746 Vitest passed / 4 skipped; 6 Bun passed / 0 failed**. Initial unsplit Vitest failed to load three Bun-only suites; rerun with correct runners passed. Five database golden cases remain excluded/not run. Changed-file lint passed; preview build OK. Nine isolated heading checks passed after fixing the temporary browser harness import, not app code.

App files: `src/lib/ai-output.ts`, `src/backend/fns/chart-review.server.ts`, `tests/ai-output.test.ts`. Documentation: revised access/retention SQL; inactive v4 SQL; canonical plan; this status; two snapshot files and application rollback; roadmap/project record; approved plan archive. No theme/shared UI/PDF/engine changes, switches, data mutations, provider calls, report republish or publication.

**Open:** verified backup and separate SQL go; complete genuine role/transaction tests and trigger-side-effect safety; authoritative Tier 2 planted manifest with unsupported-25 coverage; actual direct-provider comparison; lossless ledger projection. No new secret requested; existing direct-provider key remains undisclosed.