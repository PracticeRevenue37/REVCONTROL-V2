# Combined ledger supersession proposal — not applied

Fresh live baseline: 817 rows, 799 line-backed, nine not_pursued, ten events; ledger/event hashes match the earlier review. Only the same fifteen reviewed, untouched non-line IDs are backfilled. Before: aged A/R 6/$13,764; NCCI 12/$25,705.77; line-backed 799/$7,064.98. Projected active after: aged A/R 1/$2,700; NCCI 2/$4,491.55; line-backed unchanged; 802/$14,256.53 total. Fifteen/$32,278.22 remain in history. All amounts and events stay unchanged.

The combined fix reads back every replaced function and requires its exact expected hash. _recovery_stats additionally asserts exactly one superseded predicate, inside the shared ledger CTE, before marking anything; any mismatch aborts the transaction. Current SQL and undo are complete in fix.sql/undo.sql. They are proposals only; no migration applied.

Reader inventory:
- Recovery lists: recovery_list deliberately returns all statuses for read-only history; preview normal views and CSV use activeLedgerRows/filter; superseded rows have no Update control.
- Recovery totals, monthly/category charts, ROI PDF: shared _recovery_stats CTE excludes superseded, including all denominators.
- Admin Recovery totals/charts: shared stats plus explicit exclusion in client count. Recovered-client count already requires recovered status. Admin Control Center does not independently read the ledger.
- Reconciliation: latest-run CTE and independent older-run amount both exclude superseded; saved finding/report math unchanged.
- Limits metadata: superseded excluded; worked-month event counts preserved.
- Report Recovery outlook: saved ReportPayload buckets, not recovery_ledger; no filtering or math change.
- Enterprise dashboard: explicit rl.status exclusion, but execute grants stay quarantined; no feature enabled.
- Recovery Autopilot / appeal payment linking / appeal outcomes / automatic remit matcher: existing positive allowed statuses (identified/in_progress/won_awaiting_payment) exclude superseded already.
- Manual status changes: existing origin-state whitelist excludes superseded; proposed recovery_update also rejects edits to archived rows under row lock.
- Ledger sync: only existing aged_ar and ptp_missing_modifier scope; organization serialization and non-line row locks. Identity is practice-wide A/R or NCCI source finding provider UUID. A worked/not_pursued identity blocks a new duplicate; otherwise latest published assessment wins, only older untouched Identified rows become superseded. Replaying older/equal-time publications does not displace newer ones; repeated source keys add zero.
- History/archive/demo restoration: retains all rows/events intentionally. Old administrative demo setup is not an active product reader and must not be rerun as current ledger acceptance.

Read-only history panel reads existing org-scoped recovery_events with no new policy/grant. No superseded history exists on live until SQL go; displayed acceptance was synthetic interception only. Undo requires the exact post-backfill state and exact function definitions, refuses subsequent history/changes, never deletes rows/events/audit logs. This review is a transaction-shaped package; application must retain atomicity and revalidate hashes. No claim of PostgreSQL execution, concurrency or recurrence acceptance before approval.
