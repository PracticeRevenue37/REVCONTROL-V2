# Prompt certification fix — 12 November 2026

Backup evidence supplied by Fiza: automatic daily database snapshot 11 November 2026 15:30 UTC. Snapshot inventory not independently accessible.

Applied drizzle migration 0149, mirrored byte-identically as supabase-source 0150. Only accepted fixture hash and scorer changed. Exact prior definition in undo.sql; ACL before/after identical: postgres and service_role execute only. All latest-result, fingerprint, complete-status, threshold and immutability checks preserved. No RLS, engine, audit math or report changes.

Screen fix: src/lib/api.ts passes only exact fixed P0001 activation refusals; arbitrary errors remain masked. Logging retains fixed code/stage only. tests/api-errors.test.ts adds three synthetic regressions.

Verification: 882 Vitest passed/14 skipped; 6 Bun passed/5 skipped; 0 failed. Six synthetic admin browser checks (390/1024/1440 light/dark) show certification refusal with no overflow/runtime errors. Preview build OK. Synthetic checks do not prove a real authenticated activation. Golden tests remain staging-gated; not run against live data.

Fresh catalog result confirms v4 certification matches. Initial read showed v1 active/v4 inactive; later read showed v4 active/v1 inactive. Agent did not call activation or mutate prompt rows; no assertion about who activated it. Nothing published. v4's earlier unpublished code dependencies still require Fiza's publication.

Off-switch work stopped before code: missing reviewed switch setter and installed start_chart_review preflight rules require separately approved SQL. Proposal and complete code/test plan saved in ../2026-11-12-chart-review-switch/. No switch or review data changed.
