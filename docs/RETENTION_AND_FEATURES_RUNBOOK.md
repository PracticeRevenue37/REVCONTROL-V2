# Manual 0194 / 0195 rollout

Both scripts are UNAPPLIED. The code is prepared; no connected database writes or hosting deployment were performed.

1. Back up your database and raw storage before any irreversible deletion.
2. Run **0194_RETENTION_PURGE_RUN.sql** in your own Supabase SQL editor. Expect 195 journal rows and `purge_enabled=false`. Its hash journals the exact body in `0194_retention_purge.sql`.
3. Run **0195_REAL_PRACTICE_FEATURES_RUN.sql** separately. Expect 196 journal rows. The undo transaction is inside a block comment: it is inert when the forward file is run. To undo, copy only that transaction; it refuses unless 0195 is the latest migration and all five function definitions still match. It restores the previous definitions/ACLs and removes only 0195's journal row; it never rewrites saved reports.
4. Keep `retention.purge_enabled` OFF until you review Admin → Settings → Data retention. The due list shows names, last report and last upload dates; not patient data. The existing hourly job can process a maximum of five practices, with at most 100 storage deletions each per tick. Missing installation is off, not an implied success.
5. Turn on only through **Review turning retention on**, with a reason and fresh authenticator verification. Admin-approved deletion requests use the same path and can include clients/Test practices; automatic expiry excludes both and internal practices. No deletion request closes an account or removes its users.

## Retained evidence and safety holds

Raw uploads, chart notes, claims/lines/versions, remits, denials, sampled/AI/QA rows, scrubber rows, rejections, patient A/R, claim drill-downs and contract line traces are deleted in one practice-scoped transaction. Report bytes, versions, run financial totals, finding/recovery amounts, recovery events, BAA agreements and their exact storage files, staff roster, profiles, settings, references and existing audit-log entries remain. Findings/recovery lose clinical links/free text; numeric recovery evidence including `won_amount` is retained. Storage files are deleted only after database commit, using a private persisted manifest that includes orphan raw uploads but excludes BAA paths. Failures stay pending and are audited; only acknowledged storage paths clear from the manifest.

Purging is refused for active work, open upload batches, an active Summit demo, saved report PDF paths, or structured claim-identifying details in a retained report/run. In particular, masked claim-number/DOS appendix snapshots are **not** aggregate data. The script holds these rather than silently redacting immutable reports or claiming all PHI is gone. Unstructured prose cannot be certified de-identified by the shape check: review historical free text before activation. The unchanged historical audit log is an explicit retention exception.

Automatic expiry requires a delivered/published report and waits until both that release and the latest upload are older than the configured `retention.prospect_days` (default 90). The old alias `retention.days_after_release` is mapped to that canonical key on admin saves; it no longer drives the practice card or scrubber due query.

## Feature boundaries after 0195

The existing enabled flags control `changes_0186`, `supplemental_audit` and `adjustments_log` for all practices; these private master gates retain their existing enabled-only semantics, not rollout hashing. Overview/snapshot/drill-downs retain their existing enabled + allow-list/100% rule. Existing membership, PHI authorization, publication/current-version, plan/free trimming and fresh verification checks remain.

`uploads.accept_real` and `free_report_trim` are unchanged. A real practice still cannot upload until you explicitly open real uploads separately. A new run/report is needed to receive Overview; existing saved payloads are not enriched. Test-NPI acceptance, plan exemptions and other Test-only behaviors remain Test-only.

## Verification scope

The SQL rehearsal used a disposable local PostgreSQL 17 database with schema-derived columns and real foreign keys, the actual changed function bodies and report triggers. Authentication/session checks and Overview computation were synthetic stubs; no live RLS/auth acceptance or 12-month load acceptance is claimed. The new SQL tests exercised switch-off, admin approval, detail holds, orphan/BAA paths, preserved report/financial amounts, retry/idempotence, real-practice gates, tenant/free refusals and exact 0195 undo. Fiza's own dermatology pack supplies the long-data acceptance; no load-test script was added.

Final offline counts (15 Dec): Vitest 1,799 passed / 15 skipped / 0 failed across 240 files; Bun 7 passed / 5 skipped / 0 failed across three suites; Python 14 passed / 0 failed. Both normal preview production compilation and explicit external node-server compilation passed. Retention controls passed at 1280 and 390 px using intercepted synthetic accounts; no hosted data was touched.
