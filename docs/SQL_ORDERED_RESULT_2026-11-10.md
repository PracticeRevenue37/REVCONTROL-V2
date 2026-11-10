# Ordered SQL execution — 10 November 2026

Backup: Fiza confirmed the completed database export at 10:42 UTC (15:42 Karachi), accepting loss of later synthetic Summit changes if restored.

## 1. Reference/rule-table lockdown: applied and verified

- Applied `drizzle/migrations/0137_reference_rule_table_lockdown.sql`, mirrored byte-for-byte as `supabase-source/migrations/0138_reference_rule_table_lockdown.sql`.
- Migration transaction asserts uploads OFF and fingerprints before and after; any assertion failure aborts the transaction.
- `specialty_rules` and `fix_templates`: SELECT now requires `is_admin()`; existing restrictive session policies preserved.
- Nine reference tables: zero permissive browser SELECT/ALL policies remain. Server access preserved.
- Run 8af1b3f4: 44 findings unchanged. Fresh fingerprint including finding IDs and text before/after: `9c3a7ba46e22eddf42e1bf8067660091`.
- Report payload before/after: `e238a071ac2efa815becdacd1610d7cc`.
- Previous findings fingerprint in the old rollback document used an unspecified serialization; it was not treated as comparable. A fresh identical-query baseline was captured and asserted instead.
- Undo remains `docs/REFERENCE_TABLE_LOCKDOWN_ROLLBACK_2026-11-10.sql`; not executed because step 1 passed.

## 2. Summit canonical reset: preflight failed; NOT applied

Current state still matches reset guards: 817 ledger rows, identified_amount sum $46,534.75, four events (18–21). The new snapshot table does not exist because the package was not applied.

The prepared undo script instructs restoring `recovery_sync_run` from migration 0041. That historical function accepts broader lost-revenue/undercoding findings, whereas the CURRENT live function admits only aged A/R and NCCI missing-modifier aggregates. Therefore this is not an exact rollback of current logic. Applying with that undo would violate the approved stop/restore condition. No financial schema or data changes were made, so no step-2 undo was needed.

The existing current-state archive has not been altered; the proposed second snapshot has not been created. No republish test was performed. The safe next action is to replace the historical-function rollback instruction with the exact current function definition, then review/retry this step.

## 3–4. Stopped as instructed

- Identity-based exclusion memory and the duplicate-name/no-NPI collision guard were not applied.
- No one-time pending-row recheck: Maria's two matches remain pending.
- Report 8af1b3f4 remains unpublished. No report release or site publication.
- No switches, engine SQL, audit math, appeal rows or existing archive changed.

## Tests

- Intended Vitest runner: 127 files passed, 784 tests passed, four skipped.
- Bun parser/client-boundary suite: six passed, zero failed.
- Python staging-guard suite: six passed; total 796 passed, four skipped. Migration mirror focused rerun: three passed; source mirror byte-identical.
- Initial broad Vitest invocation attempted three Bun-only files and produced import errors; corrected intended runners passed. No application test assertion failed.
- SQL catalog checks: rules admin-only; reference browser-policy count zero; fingerprint/count checks passed.
- Full role matrix/fixed-date golden and authenticated UI acceptance remain unavailable without disposable staging; no equivalent pass claimed.
- Preview diagnostic: build OK after migration regeneration.

Exact executed SQL is preserved in the applied migration and its source mirror. No secrets required.