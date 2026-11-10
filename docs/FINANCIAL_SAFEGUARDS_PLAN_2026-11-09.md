# Financial preservation, Summit restoration, retention and SEO

Review-only proposal for Aliza's 9 November 2026, 16:10 UTC decisions. No migration, cleanup, purge, audit, AI request, switch change or publication was executed. `uploads.accept_real` was read as `false`. Application implementation requires plan approval; database execution additionally requires reviewed complete SQL, backup evidence, disposable acceptance and the exact reply **SQL go**.

## 1. Verified deletion risks and every relevant CASCADE

Current hosted definitions were read from `pg_constraint` and `pg_get_functiondef`, not inferred solely from migrations.

| Parent deleted → child affected      | Constraint                          | Current action |
| ------------------------------------ | ----------------------------------- | -------------- |
| denials → appeals                    | appeals_denial_id_fkey              | CASCADE        |
| appeals → appeal_status_events       | appeal_status_events_appeal_id_fkey | CASCADE        |
| organizations → appeals              | appeals_org_id_fkey                 | CASCADE        |
| organizations → appeal_status_events | appeal_status_events_org_id_fkey    | CASCADE        |
| organizations → recovery_ledger      | recovery_ledger_org_id_fkey         | CASCADE        |
| organizations → recovery_events      | recovery_events_org_id_fkey         | CASCADE        |
| recovery_ledger → recovery_events    | recovery_events_ledger_id_fkey      | CASCADE        |
| audit_runs → findings                | findings_run_id_fkey                | CASCADE        |
| findings → qa_reviews                | qa_reviews_finding_id_fkey          | CASCADE        |

There are **no direct CASCADE foreign keys into denials or remits**. That does not make them safe: `delete_file(uuid)` explicitly deletes both. Payment-file deletion also clears claim-line allowed/paid/CARC/RARC values. `purge_org_phi(uuid,text)` explicitly deletes denials, remits, claim lines and claims. Deleting a denial then destroys appeals and their events through the chain above.

Additional upstream cascades relevant to this review:

- claims → claim_lines (`claim_lines_claim_id_fkey`). Remit/denial claim-line references use default NO ACTION, not CASCADE.
- files → child files (`files_parent_file_id_fkey`), CPT frequency (`cpt_frequency_source_file_id_fkey`) and scrub batches (`scrub_batches_file_id_fkey`). ZIP deletion therefore needs descendant handling.
- audit_runs → reports (`reports_run_id_fkey`) and contract_line_calculations (`contract_line_calculations_run_id_fkey`), among other operational children. Stored financial reports must not disappear as a side-effect of an input-removal action.
- organizations → recovery_limits (`recovery_limits_org_id_fkey`) also cascades; it is a settings dependency rather than a financial line/payment history.

Recovery does **not** currently have a denial FK. Its appeal, claim-line, finding and run references use SET NULL. Remit references from appeal payment events use default NO ACTION. A RESTRICT proposal must protect the existing dependency paths; it must not claim to change a nonexistent recovery→denial constraint.

### Proposed change

- Add `files.deleted_at`, `deleted_by`, `delete_reason`; retain rows, storage and financial inputs. Hide archived uploads in the normal file list. Fresh existing step-up, authorization and hash-chain logging remain mandatory. No existing RLS widening.
- Replace the complete `delete_file` definition and its storage-return contract. Update every browser caller: Delete, Replace, failed-replacement cleanup. A hide-only operation must not return a path that the browser destroys.
- Add a direct-table hard-delete guard checking the selected file **and descendants**, claims/lines, denials, remits, appeals, recovery and contract references. It must fail closed on missing provenance; the RPC alone is insufficient.
- Propose explicit RESTRICT for `appeals_denial_id_fkey`; protect recovery→appeal/claim-line and historical event dependencies from loss. Present organization/run deletion guards separately rather than changing unrelated lifecycle behavior silently.
- Archive only: locked engines read base tables, so hiding a file **does not exclude its inputs from future audits**. Exclusion would need separately approved input architecture/engine work and is not part of this plan.
- Keep published totals unchanged. Do not rewrite existing reports during archival; mark genuinely affected source-removal reports as superseded only under the separately reviewed provenance rule.

### SQL review boundary

The minimum requested FK change will be written explicitly, for example:

```sql
ALTER TABLE public.appeals
  DROP CONSTRAINT appeals_denial_id_fkey;
ALTER TABLE public.appeals
  ADD CONSTRAINT appeals_denial_id_fkey
  FOREIGN KEY (denial_id) REFERENCES public.denials(id) ON DELETE RESTRICT;
```

This is a **fragment for review, not an execution-ready migration**. Applying it alone would leave destructive explicit DELETEs and storage deletion intact, and could break current purge/Replace behavior. The complete package must include full routine definitions, guards, grants, callers and rollback, after plan approval. No migration number is assigned or file placed in applied migration folders yet. Existing QA follow-up SQL remains independent and unapproved for execution.

## 2. Canonical recovery identity and lossless cleanup

Hosted `recovery_sync_run` already keys denial and underpayment opportunities by claim-line UUID, but uses `ON CONFLICT DO NOTHING`: later runs do not refresh them. A/R and missing-modifier keys contain the run UUID, allowing repeated aggregate entries.

Read-only Summit facts at investigation time:

| Measure                                                              |                  Current value | Proposed after value                            |
| -------------------------------------------------------------------- | -----------------------------: | ----------------------------------------------- |
| Ledger rows                                                          |                            817 | Not calculated until identity is proven         |
| Ledger Identified estimate                                           |                     $46,534.75 | Not calculated; never guess by matching amounts |
| Latest currently published report, selected by publication timestamp | $22,357.90, 6 Nov 16:21:47 UTC | Exactly unchanged                               |
| Older published baseline                                             | $22,403.40, 4 Nov 12:16:06 UTC | Exactly unchanged                               |
| A/R aggregate candidates                                             |   6 rows / 6 runs / $13,764.00 | Candidate only; amounts vary                    |
| Missing-modifier aggregate candidates                                |  12 rows / 6 runs / $25,705.77 | Candidate only; amounts vary                    |

Version numbers reset per run: choosing the largest report version incorrectly selects the older version-7 report. Reconciliation must choose the latest eligible publication, then use observation membership rather than a ledger row's original run ID.

### Proposed migration and cleanup design

- One canonical ledger identity: practice + stable claim + stable line + normalized finding type. Verify persistence across replacement/re-upload; do not treat a new row UUID as a new financial opportunity. Stable identities stay internal/hashed, never in logs or email.
- Reuse `recovery_events` for status history. Add append-only recovery observations for every run/finding/baseline; add `merged_into_id` and canonical identity to ledger rows. Retain original duplicates as non-counting aliases rather than deleting their payment/status histories.
- Preserve each original event, status, appeal link, owner, note, evidence and baseline. Conflicting status/baseline or unprovable identity is blocked as **Needs engineering review**, not resolved by choosing the biggest amount or highest status.
- Missing-modifier findings need actual member claim-line identities. Nonclaim A/R needs a typed population/period identity: never invent a claim to force it into the line key or merge on title alone. Unresolvable historical aggregates remain excluded from automatic cleanup pending review.
- Preserve payment transactions in a separate immutable evidence path. The current parser upserts remits by claim-line ID and can overwrite/collapse payments; retaining ledger rows cannot reconstruct transactions already lost. Retained synthetic source files/re-upload can supply new evidence, but not restore unavailable historical events.
- Payment replay, allocations across finding types, partial payments and reversals must not count the same cash twice. Engine input selection and engine dollar formulas remain unchanged.
- First produce a SELECT-only candidate manifest and before/after projection. Present **Identified before / canonical after / duplicates excluded / unresolved amount / latest report total** side by side. Recovered cash and payment/event counts reconcile separately.
- Cleanup is a separately approved, queued transaction with exact-count/fingerprint assertions, retained aliases, idempotence and rollback rehearsal; no automatic cleanup on publication or page load.

New proposed tables: recovery observations and immutable payment evidence (final names in complete SQL). Each needs CREATE → GRANT → RLS → explicit tenant/role policies, and isolation matrix tests. No change to existing RLS or report calculations.

## 3. Summit re-upload and complete golden coverage

- Fix both server hash arbitration (`bind_upload_content`) and the separate ZIP-member hash precheck; ignore archived/missing file rows, retain org/hash locking and active-source duplicate rejection. Check connector remote-version arbitration too.
- Re-upload must also verify canonical source selection, overlapping X12/CSV precedence and old→new line identities. Ignoring a hash does not restore vanished appeals or recovery links.
- Aliza uploads the authoritative golden files and starts the audit herself after acceptance. No automated Summit reset, upload or rerun.
- `docs/golden_expected.json` has **no `as_of` field**. Its period ends **2026-09-15**, and the generator defines `AS_OF = END`. Proposed explicit test instant: **2026-09-15 12:00:00 UTC**, date sourced from the existing fixture; no dollar target or engine change. Confirm the disposable database actually reports that date before testing. Do not claim that passing a JavaScript date pins PostgreSQL `current_date`.
- Verify a disposable-only database clock approach and compatible authentication clocks without altering engine SQL or shifting deadlines. If unavailable, fixed-clock engine acceptance stays blocked.
- Current comparator has **30 checks: 28 fixture comparisons and 2 invariants**, not a verified 34/34. Seven local comparator/single-source unit tests passed; this is not a golden engine run.
- Extend comparison to every numeric fixture result: provider line counts, all seven denial-category counts, A/R >120 dollars, duplicate/missing-diagnosis counts, unspecified shares, charge lags and both planted specialty counts, plus existing payer/E/M/modifier/A/R/130/$861.02 figures. Check period, payer/CPT/start-date scope and planted applicability separately.
- Maintain an explicit coverage manifest and mutate every expected figure in negative-control tests. Missing data fails; not-applicable planted exclusion against official lists is stated, never counted as a pass. Report the true numerator/denominator rather than forcing 34 checks. Historical headline dollars require an independently approved fixed-date expectation; they are not present in this JSON.

## 4. Ninety-day retention and dry-run

Canonical `retention.days_after_release` is absent. Hosted `retention_due` and `scrub_due_files` use 180-day fallbacks. Public privacy/security copy promises 90 days for non-client raw uploads/notes after report delivery. Draft scrub files measure from receipt, not report publication.

SELECT-only review at **2026-11-09 16:10:00 UTC** using the current organization predicate with a 90-day threshold:

| Proposed eligibility                                            |  Count |
| --------------------------------------------------------------- | -----: |
| Organizations due                                               |      0 |
| Files, chart notes, claims, claim lines in those organizations  | 0 each |
| Denials, remits, appeals and recovery rows to preserve          | 0 each |
| Pre-submission files older than 90 days, separate receipt clock |      0 |

These are current eligibility counts, **not proof of safe purge execution**, not a future guarantee, and not a count under a redesigned per-file policy. No purging function, storage deletion or maintenance job was called.

### Proposed alignment

- Set one authoritative value of 90, align full definitions of `retention_due` and `scrub_due_files`, Admin Engine Settings, practice Settings and public promises. Ninety-day A/R buckets, scorecard targets and re-audit periods are unrelated and untouched.
- Preserve the published non-client policy scope; explicitly review current code's wider eligibility (it excludes internal organizations but not clients). Do not silently broaden purge scope while aligning the number.
- Before enabling shorter retention, replace storage-first destructive maintenance. Preserve numeric financial records/status/payment history, redact or expire PHI fields and attachments under an explicit field inventory, record a durable job, and retry storage disposal after approved database work. Soft deletion is not permission to retain raw PHI forever.
- Dry-run output must include report-release and draft clocks, ZIP descendants, active jobs, storage objects, all protected dependencies and hold reasons. Counts only; no patient identifiers, filenames or free-text evidence.
- Rerun the SELECT-only inventory immediately before any separately approved execution. A transaction rollback cannot undo object storage deletion.

## 5. SEO findings and proposed fix

Raw published HTML was fetched without JavaScript. Sixteen public content/auth pages and two aliases returned 200 with the same root title/description. Source already has page-specific heads; shared `src/routes/_public.tsx` sets `ssr:false`, preventing their intended server rendering. `/about` returns a true 404; no current source or fetched-page About links were found. No About page is needed unless an external link is supplied.

Proposed pages/files: public route layout; cookie-consent hydration in `PublicLayout`; existing leaf heads (including home, sample/hearing, pricing, free audit, privacy, terms, security, API docs, status and auth pages); alias redirects. Enable public SSR only after browser-import/consent safety checks. Retain existing SEO mechanism and design; give each content page distinct title/description/OG fields. Verify raw localhost HTML, alias HTTP statuses/Location and 404 behavior. Status stays OFF; no new About content, SEO service or broad redesign.

The published URL cannot change until Aliza/Fiza publishes. Do not describe preview-only corrections as a published SEO fix.

## 6. Docker and staging checklist

### Docker-required checks actually wired into `tools/ci_db_tests.sh`

1. Start/discard an isolated local backend and apply every numbered source migration fresh.
2. RLS suite (`supabase-source/tests/rls_test.sql`).
3. Policy suites: claim scrubber, contracts, coder quality, enterprise access.
4. Full role/table/bucket/RPC isolation matrix.
5. Known-leak RLS negative control must fail for the intended tenant-leak assertion.
6. Checked-in and regenerated audiology rules SQL.
7. Actual generated-data ingestion, audit engines, report payload golden comparison and changed-dollar negative control.

### Additional isolated-database checks to wire/run, not currently all part of that CI job

- Proposed QA SQL: `qa_followup_leie.sql` (90% hold, run/list-bound approval, alert persistence), summary promotion and model-retirement grants.
- Financial soft-delete/hard-delete refusal, Replace/ZIP restoration, canonical ledger merge/history, payment replay/partials/reversals and unchanged published totals.
- Existing appeal/recovery flow and limits; upload limits, five re-upload cases, atomic Replace, readiness/timeouts, duplicates and grouped notices; repeat-free audit and product operations suites.
- Reference atomic reload/clearance/reversal suites; queue final-failure/missing-queue/20-audit load and killed-worker recovery; security/login/MFA/tenant integration checks.
- Golden clock and all-figure negative controls. Old engine-equivalence/demo scripts are not a substitute and require scope review before reuse.

Docker is absent here (Podman also absent); none of these database tests ran. GitHub's Linux runner needs Docker, backend CLI, PostgreSQL client, Bun and Python. No hosted production/Summit fallback.

### Not inherently Docker-dependent

- Install/typecheck/lint/unit/parser/fuzz/comparator tests run without a database.
- Playwright signup→verified email→upload→report→PDF, coder QA keyboard decisions, Audit Guide and role flows need a separately paired **synthetic staging app** containing the PR revision, Chromium, delivered-mail inbox, normal MFA/Turnstile, fixtures and independently provisioned scoped cleanup.
- Actual AI regression needs a working direct-provider key, exact inactive candidate matching the PR and unrounded E/M ≥90% / procedure ≥95%. Docker does not supply provider connectivity, BAA evidence or permission to activate.
- Stripe test checkout, SFTP receipt, partner SSO/webhooks and email delivery require their own approved test services/setup. Docker alone does not close them.

## Evidence and boundaries

- Focused existing unit tests: **7 passed / 0 failed** (2 files).
- Read-only hosted schema/settings/function/aggregate/eligibility checks and published raw-HTML probes completed.
- Full suite not rerun for this documentation-only proposal; last reported full safe local suite was **675 passed / 4 skipped**, not fresh evidence. Existing lint failure remains open.
- No application code, SQL migration, data cleanup, settings, switch, secret, engine math, existing RLS, theme or publication changed.
- Complete final SQL/rollback remains to be authored after plan approval and must be reviewed separately. Backup and disposable acceptance are required before **SQL go** execution; original lost financial history cannot be reconstructed without source evidence.
