# Appeals workbench timeout — read-only review

Not applied. Live has 20 `57014` cancellations, all on 2 November 2026 between 10:59:30 and 14:31:41 UTC. The current statement statistics show 157 successful calls, mean 159.16 ms, maximum 1,167.02 ms. Failed executions are not represented by those successful timings.

The current workbench already uses grouped allowance history instead of per-denial correlated lookups. It still joins positive-allowed claim lines to claims twice. Existing organization, claim-line and unique denial indexes are present. A read-only allowance aggregate plan on Summit TEST returned 1,715 history rows, 28 groups, 281 shared buffer hits, no disk spill, and 251.204 ms execution. Sequential scans are reasonable for this small practice-wide dataset; no unsupported missing-index claim is made.

The proposal materializes the five required history columns once and derives both aggregates from it. It preserves the current arithmetic, deadline handling, role/tenant checks, masked references and every output column. Undo restores the exact current definition, guarded against intervening changes. No index or timeout increase is proposed without evidence that it helps.

Acceptance after SQL go: compare old/new rows bidirectionally with EXCEPT ALL on synthetic fixtures (null/zero units, absent history, null payer, learned-rate boundaries, eligibility and expired appeals); capture both plans and timings at realistic volume under coder/admin sessions; owner/sales/unassigned coder must be refused. No proven speedup or resolution of the historical cancellations is claimed before that test.
