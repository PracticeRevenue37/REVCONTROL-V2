# LEIE import validation — Nov12 review
Code implemented: exact ordered 18-column OIG header; strict quotes/field counts; invalid identity, NPI or dates fail the entire parse; valid BUSNAME/no-LASTNAME rows counted separately in safe diagnostics and staging response. No business schema change. Shared generic readers retain non-strict mode.

Files: src/backend/fns/refresh-reference.server.ts; tests/leie-validation.test.ts; tests/leie-diagnostics.test.ts; src/backend/fns/AGENTS.md; roadmap.md.

Focused synthetic tests: 39 passed, 0 failed. Preview build OK. Full Vitest attempt: 898 passed, 14 skipped, 2 failed assertions (pre-existing missing migration source mirror, 150 copies vs 151 migrations) and 3 suite-load failures (Bun-only suites run under Vitest). Stopped; no unrelated repair performed.

Live read-only active count: 80,583. leie_activate currently verifies raw staged count only; no 5% or delta gate. Full proposed.sql adds atomic table locks, existing-dedupe person count, inclusive 5% against current count (76,554..84,612 at 80,583), before-swap numeric added/removed audit counters, and keeps existing swap/progress/signature/grants. Record changes count as one removal plus one addition. Proposal and undo unexecuted; SQL acceptance/boundary tests not run. No actual additions/removals available without an approved reload.

No live download, reload, reference data changes, SQL application, sample CSV load or publication. Real uploads read-only OFF. Before reload: approve/test SQL and resolve suite blockers. Business counts are safe logs/staging-response counters, not persistent new columns.
