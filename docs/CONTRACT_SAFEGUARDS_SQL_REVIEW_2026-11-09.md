# Contract safeguards: exact unapplied SQL and backup review

## Approval boundary

The approved plan authorizes proposal preparation and a synthetic QA browser test only. Nothing in this review has been applied to any database. No migration number is assigned, no migration journal is changed, and no switch is enabled. `docs/contract-safeguards-proposed.sql` contains the entire proposed SQL for one independent export safeguard. It is deliberately outside migration directories.

This is **not the complete contract-safeguards implementation**. The provenance/import/assessment work below is stopped at documented integration conflicts. No speculative queue or calculator patch is included.

## Safe independent proposal: complete paged numeric export

The current installed `contract_dashboard(uuid)` returns at most 500 detail rows while computing aggregates over all rows; the app export currently filters those capped rows. The proposed new `contract_variance_export_page(uuid,uuid,uuid,integer)` instead iterates all flagged calculation rows for one explicitly selected current published report using a stable calculation-ID cursor, bounded to 1–500 rows per call.

- Each page rechecks real session, tenant/coder assignment via `scrub_can_access`, PHI authorization, fresh step-up, existing `contracts` plan permission, and default-OFF `contract_safeguards` flag.
- Only the latest report version for its run is accepted, and it must be published, not withdrawn and not held. Report sharing lock protects the current page from withdrawal races. Client must discard the export if any later page fails these checks; do not serve a partially collected download.
- Source calculation rows for a published report are already immutable through `contract_snapshot_guard`; no new snapshot or data backfill is needed.
- Output is explicitly projected: existing masked claim reference, payer UUID, CPT, month, stored expected/allowed/variance. No raw claim ID, chart note, patient field, arbitrary trace object, contract source string or free text is returned. Cursor is the calculation-row UUID, not a patient/claim identifier; it is checked against the same tenant/run on every request.
- `total_rows`, `has_more`, `next_cursor`, and `complete` make page truncation explicit. A consumer must start with null cursor and collect all pages until `has_more=false`; `complete` indicates traversal has reached its final page, not that a one-page request contains all rows.
- No dollar calculations or rounding are added; numeric values are copied unchanged. No payer name or explanation is reconstructed from free text. Safe typed explanation export remains separate.
- Every page inserts one fixed-action activity row using the existing hash-chain trigger. User-facing CSV assembly, download logging/readback, cancellation and limits remain unimplemented; the current export path is not switched to this function.
- Feature flag is not inserted/enabled. The installed `feature_enabled` falls OFF for an unknown `contract_safeguards` flag. Registration through the existing Admin switch flow and isolation tests must precede any application/integration.

### Exact touched objects if separately approved and applied

**Create:** only `public.contract_variance_export_page(uuid,uuid,uuid,integer)` and its EXECUTE privileges.

**Read, do not alter:** `reports`, `contract_line_calculations`; helpers `security_session_valid`, `scrub_can_access`, `can_see_phi`, `security_require_step_up`, `plan_allows`, `feature_enabled`; existing role/session/plan/flag tables indirectly through those helpers.

**Write at later authorized invocation, not at migration time:** one `audit_log` row per page; existing hash-chain trigger remains unchanged.

**Unchanged:** every table, all existing RLS/grants/functions/triggers, engine SQL, all 13 checks, contract calculators, stored report payloads/totals, Summit fixtures, queues and schedules. No new table is justified for this independent export slice.

### SQL acceptance required before application

NOT RUN: disposable PostgreSQL compilation, role/tenant matrix, actual golden engine. Add the new RPC to the isolation matrix in the same future approved application change, not now while it does not exist.

Concrete synthetic cases required: 501 flagged rows yield pages500/1 and identical stored-value reconciliation; 0 rows returns empty complete result; foreign cursor refused; Free/anonymous/sales/unassigned coder refused; assigned coder and owner/member only under existing allowed plans; withdrawn/held/superseded report refused; expired/revoked session and stale step-up refused; flag OFF refused; withdrawal between pages aborts/discards download; activity hash-chain valid; malicious trace/source text absent from DTO; golden130/$861.02 and engine/RLS fingerprints unchanged.

## Stopped portions and precise conflicts

1. **Reference provenance:** `contract_import_localities(jsonb)` upserts on `(year, locality, cpt, modifier)` and overwrites version/source. `contract_claim_expected` reads this mutable table, falling back to `ref_mpfs`. Recording a hash in a new metadata table alone cannot freeze the rates actually consumed or prove artifact coverage. Version-pinned consumption requires changing that calculator's reference lookup, which participates in the locked engine path. Stop; do not patch it under this approval.
2. **Heavy imports:** `ref_reload_runs` jobs are bound to SAM/LEIE lifecycle; ICD-10 has separate release/claim/activation functions. `audit_job_runs`/pgmq dispatch is bound to audits. None is a generic contract-import lease. Reusing it by changing existing worker dispatch or adding a new job store needs a concrete separate queue design and isolated concurrency tests. Do not append contract work to the audit engine queue.
3. **Unsupported assessment:** existing contract schema accepts structured modifier/reduction/carve-out terms, not the source clause text plus trusted human assessment identity. A separate readiness assessment can annotate new work, but cannot prevent the old calculator/activation path from using unverified rates without a separately approved enforcement change. No “exact” amounts or automatic appeal eligibility are asserted.
4. **Export explanations:** the current trace JSON is arbitrary nested text. The independent SQL intentionally excludes it; a typed, PHI-safe explanation projection requires separate output comparison and does not justify exporting the raw trace.

No applied workaround, new evidence rows, CMS load, contract activation, engine execution or source-view rewrite occurred. These portions remain blocked; explicit narrow authorization plus an isolated test target would be needed to continue.

## Backup: what, where and restore

Before any separately approved application:

1. Open **More → Database → Manage → Settings → Export project data → Export data**. On **Database**, choose **Export → Start export**.
2. Download from the emailed link or **More → Storage**. Retain the download in secure access-controlled storage outside this project. No export was started here and no current downloadable backup inventory was verified.
3. Database export preserves structure/data and user accounts with password hashes. Limits: database≤15GB, export≤5GB, one export per24h; backend must be running. A paused backend must be resumed before export.
4. Storage files are excluded from both daily snapshots and database exports. Download them separately from **More → Storage**. Preserve source code, provider configuration and secret configuration separately; never attach secrets to this review.
5. Open **More → Database → Manage → Backups** and record the selected snapshot's exact UTC timestamp. Daily snapshots retain up to roughly14 days and cover schema/data only; actual timestamps/counts are unknown here.
6. Restore in the same project's Backups page with **Restore to this backup**, then confirm. Later writes are permanently lost; schema reverts with data; database is unavailable for a few minutes. Taking an export first preserves the current state. There is no per-table or point-in-time restore and no promise the restore is reversible.
7. For isolated rehearsal, restore the export into a separate project the user owns, reconfigure sign-in providers/API settings and test sign-in. Database export includes password hashes. Backups-page restore cannot target another Cloud backend. Remix is structure-only, not a data clone.
8. After restoration, test app compatibility with restored schema and fix any mismatch through a separately approved complete numbered migration. Keep switches OFF and do not publish as part of this review.

For this proposed additive function, a separately approved forward fix could remove/replace only the new function; that is not a guaranteed substitute for recovery planning. No down migration is applied or authorized.

## Verification and files

Retained `tests/qa-keyboard.browser.py` intercepts all external requests, uses synthetic local-origin session/context/MFA/encounter/note responses, and has no external credential/config-file reads. Nine width/theme combinations pass A/E/R(reason)/N and synthetic readback. It does not certify real backend permissions, persistence, AI quality or review-time storage.

Fresh full local suites: Vitest620 passed/4 skipped, Bun6 passed, Python6 passed, Node6 passed = **638 passed/4 skipped/0 failed**. Contract validation is included (8 tests); nine additional synthetic browser width/theme cases passed. Latest harness build OK. PostgreSQL/golden/isolation remain NOT RUN without a disposable target; five engine-golden cases excluded, not silently counted as passes. No application-code or appearance changes, migrations, AI calls, switch changes or publishing.
