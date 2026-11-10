# Approved plan: implementation status

## Preview changes verified

- Public SSR restored without changing styling; consent storage read moved after hydration. Raw server HTML has distinct titles/descriptions for all16public leaves; dermatology alias301, MFA alias307. About remains404 with no internal links found. Published URL is unchanged until the user publishes.
- Upload Delete no longer invokes destructive legacy RPC/storage cleanup; it refuses while safe_file_archival is OFF. Future gated archival requires step-up, exact filename and controlled reason. Replace is explicitly paused, not falsely described as working safely. Archived rows are ignored in upload-list/name and ZIP-member duplicate checks. Server top-level binder correction remains proposed SQL, so re-upload is NOT certified.
- Maintenance does not delete storage, raw/financial rows or rewrite reports; due deletion/retention is held and logged with a fixed action. This is a safety stop, NOT implemented90-day PHI disposal. Published maintenance is unchanged.
- Retention screens distinguish approved90-day policy from absent/current configuration; no canonical setting changed. Saving the policy is blocked until reviewed SQL/dry-run.
- Golden fixture adds only as_of2026-09-15; all prior figures unchanged. Comparator covers45numeric results+3dates+headline invariant=49, not forced34. Missing engine/provider observations fail. Each numeric field has a mutation test. Runner refuses a wrong/missing actual isolated DB date before creating synthetic data. Fixed-clock infrastructure is not implemented or verified, so actual golden CI remains BLOCKED.

## SQL provided, not applied

1. `docs/FINANCIAL_PRESERVATION_PROPOSED.sql`: full PhaseA safety/archival definitions, RESTRICT dependencies, hard-delete refusal, hash binding and90-day selection. It stops old purge/redaction/Replace calls; it does not implement lossless recovery normalization or raw-PHI disposal. Applying it changes deletion/maintenance behavior and may refuse administrative cleanup. Review that explicitly before SQL go.
2. `docs/FINANCIAL_RETENTION_DRY_RUN.sql`: SELECT-only proposed eligibility/dependency counts. Earlier current-predicate90-day read returned0due organizations/0rows/0scrub files; rerun the final predicate immediately before approval.
3. `docs/RECOVERY_IDENTITY_REVIEW.sql`: SELECT-only candidate inventory; no guessed after-value or cleanup. It names remaining structural requirements but is NOT a complete recovery migration.
4. `docs/rollback/2026-11-09_financial_routines_rollback.sql`:12exact hosted definitions/effective execution grants. It restores older unsafe routines; column/trigger/FK rollback is not included or certified. A complete applied-schema rollback still needs disposable verification. Do not present this snapshot as a tested full rollback.
5. `tests/sql/financial_preservation.sql`: disposable rollback-only deletion-refusal/financial-value assertions; NOT RUN. Isolation matrix adds archival-invalid-file and legacy-delete refusal probes; no existing RLS altered.

## Blockers and unchanged facts

- **Canonical recovery / cleanup:** historical A/R/missing-modifier aggregates have no proven source/member identity; existing remit upserts overwrite transaction snapshots. Equal titles/dollars cannot prove copies. No complete lossless sync/merge/payment SQL or after-total claimed. Need retained source evidence plus disposable identity/payment/partial/reversal/concurrency acceptance.
- **Retention:** safe field-level PHI expiry/attachments and durable disposal retry still require separate full SQL/lifecycle review. Safety holds retain raw files, so the90-day deletion promise is not certified.
- **Database tests:** Docker and Podman absent. No migrations applied, no hosted fallback, no golden/RLS/payment/file restoration acceptance. Schema rollback/daily backup latestUTC evidence unverified.
- **Staging:** needs PR-matched isolated app/backend, actual delivered-mail sink, normal MFA/Turnstile, synthetic fixtures and scoped cleanup; working AI/service test setup is separate from Docker.
- **User actions:** do not re-upload Summit until server duplicate/provenance acceptance; user uploads/starts audit herself. No automatic restoration, payment/status changes or audits.
- No engines,13checks,dollar formulas,existingRLS,theme/globalCSS/sharedUI,settings/switches,secrets,AI calls or publication changed.

## Tests

- Final Vitest:708passed/4skipped/0failed,114files.
- Bun parser/boundary:6passed/0failed. Python staging-target guards:6passed. Node bridge guards:6passed.
- **Total safe local:726passed/4skipped/0failed.** Five gated Bun engine-golden cases were excluded/NOT RUN, not included in passes.
- Existing synthetic coder keyboard A/E/R reason/N:9/9width-theme cases passed; publicSSR/consent/login browser checks9/9passed. These do not certify real auth/persistence.
- Server rawHTML16leaf routes checked separately; both alias redirect responses correct. Preview compilation buildOK.
- Lint not rerun; previous failure remains open and no claim of clean lint/typecheck/staging/SQL.

## Files touched

- SEO:src/routes/_public.tsx,src/routes/_public.sample-report.index.tsx,src/routes/_public.sample-report.dermatology.tsx,src/components/layout/PublicLayout.tsx;src/routes/AGENTS.md.
- Upload/retention:src/lib/{upload-checks,retention,api,product-operations}.ts,src/types.ts,src/components/upload/UploadCenter.tsx,src/backend/fns/{parse-file,daily-jobs}.server.ts,src/pages/admin/EngineSettings.tsx,src/pages/portal/Settings.tsx;upload/backendAGENTS.md.
- Golden/tests:docs/golden_expected.json,tools/{golden-compare,ci_golden_engine}.ts,tools/ci_db_tests.sh,tools/AGENTS.md,tests/{ci-golden-compare,financial-preservation}.test.ts,tests/sql/{financial_preservation,role_isolation_matrix}.sql.
- Records/proposals:docs/FINANCIAL_SAFEGUARDS_PLAN_2026-11-09.md,docs/FINANCIAL_IMPLEMENTATION_STATUS_2026-11-09.md,threeSQLreview files/rollback above,docs/{CI_ACCEPTANCE,PROJECT_RECORD}.md,roadmap.md,archived approvedplan. Standing removal/recovery decisions saved in project memory.
- Migrations: **none**. Secrets required for this preview slice: **none**.
