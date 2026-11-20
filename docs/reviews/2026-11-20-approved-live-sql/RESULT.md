# Approved live SQL — 20 November 2026, 17:12 UTC request

Backup confirmed by Fiza: 20 November 2026 15:34:51 UTC. Live synthetic-only; uploads.accept_real=false before execution. No reports published, November catch-up invoked or email sent.

## Applied once

- 0169_ledger_v2_supersession: exact approved body. Only outer BEGIN/COMMIT omitted because the migration tool owns the atomic transaction. Ledger/event and all function baseline hashes matched; all replacement readback checks passed, including the exact one superseded predicate inside the _recovery_stats shared CTE before status changes. Applied migration/body comparison passed.
- 0170_monitoring_complete_plan_eligibility: byte-for-byte approved file; post-definition MD5 faf5697067bca3a6a47f007693200831. Complete and legacy Monitoring eligibility, masking, access/TEST guards preserved. No tick/dispatcher invocation. Existing November dispatch remains 2026-11-03T06:00:05.140837Z, runs_enqueued=1.
- 0171_revoke_public_elevated_table_grants: complete attempt rolled back with permission denied on default privileges. Authorized retry omitted only ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin and excluded that creator from the final defaults check. All other approved statements unchanged, with transaction owned by the tool.

## Summit TEST readback

| Metric | Verified |
|---|---:|
| All retained ledger rows | 817 |
| Active rows | 802 |
| Active Identified amount | $14,256.53 |
| Superseded rows | 15 |
| Superseded Identified amount | $32,278.22 |
| Line-backed rows | 799 |
| Not pursued rows | 9 |
| Events | 10, unchanged |

Event snapshot MD5 remains 28c5f9688de8366016b271f86260adf4; ledger exact post-backfill hash checked inside the transaction. Amounts were not recalculated or changed; only the fifteen reviewed statuses changed, with the existing hash-chain audit insertion. No engine/rule/golden changes.

## Recovery stats

Installed _recovery_stats hash: 1747ae69ae41a07a1fc9b30e8c992273; filter count=1. The read-only tool cannot execute this restricted function (42501). No grant was widened. Totals below come from its same installed SELECT calculation applied read-only to Summit's rows, not a claimed authenticated RPC call:

| Field | Value |
|---|---:|
| lines | 802 |
| identified | $14,256.53 |
| recovered | $0.00 |
| in_progress_paid | $4,253.67 |
| open | $13,767.73 |
| won_awaiting | $0.00 |
| written_off | $0.00 |
| not_pursued | $488.80 |
| recovered_lines | 0 |
| recovered_pct | 0.0% |
| avg_days | null (no recovered rows) |

In-progress paid is recorded partial payment, not recovered cash. Identified includes retained Not pursued amounts by the existing definition; no formula changed.

| Engine/category | Active rows | Identified | Open |
|---|---:|---:|---:|
| underpayment / underpaid_cpt | 756 | $4,902.50 | $4,902.50 |
| ncci / ptp_missing_modifier | 2 | $4,491.55 | $4,491.55 |
| ar / aged_ar | 1 | $2,700.00 | $2,700.00 |
| denials / coding_bundling | 17 | $737.75 | $573.75 |
| denials / eligibility | 9 | $482.70 | $426.75 |
| denials / prior_auth | 7 | $402.55 | $293.05 |
| denials / medical_necessity | 7 | $399.23 | $280.03 |
| denials / missing_info | 3 | $140.25 | $100.10 |

## Elevated grants remaining

Readback: zero direct public-table elevated grants and zero effective table/role pairs for anon/authenticated/sandbox_exec across TRUNCATE, TRIGGER, REFERENCES, MAINTAIN. postgres public-table defaults cleared. supabase_admin defaults remain: all four privileges for anon and authenticated (eight entries). Existing tables are protected; a new public table created by supabase_admin may inherit them. That creator's authorized operator must run the omitted statement before its future tables can be considered protected by default. Do not broaden applying-role access to work around this.

## Contract save proposal and booking

docs/reviews/2026-11-20-contract-save-coder-access/fix.sql and undo.sql are unapplied. The only proposed change removes coder from contract_save's allowlist; owner/admin remain conditional on organization access and step-up. Current database still permits coder eligibility while the app refuses it. Undo restores that discrepancy. Baseline hash 87e7d35128b915af903fec7fd85d6ee6; proposed hash 3b7730b30b8d697d242fd49a1f1a4d60.

Fiza now permits mail to the bare team inbox revlensucontrolbilling@gmail.com and info@revcontrolai.com as well as the existing Gmail plus-addresses. The previous destination-only booking blocker is removed. No email or booking submission made in this SQL task; genuine signed-in submission/receipt is still unverified. No production flags enabled or provider switched.

## Verification limits

Exact proposal/migration comparisons, database hashes/counts/amounts/events and privilege readbacks passed. Numbered source mirrors are byte-identical. Genuine Recovery UI, future concurrent sync recurrence, monitoring scheduling and email receipts were not exercised; no data-mutating acceptance run was fabricated.

Offline verification: Vitest 1,282 passed/14 skipped; Bun 6 passed/5 skipped; Python 13 passed. Combined 1,301 passed/19 skipped/0 failed, including six new contract-save proposal regressions. No app presentation or server handler changed in this task.