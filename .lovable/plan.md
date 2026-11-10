# Summit TEST: archive and rebuild from a fresh golden run

## Approval boundary
Proposal only. Apply nothing, start no audit, release no report, publish nothing and change no switches. The held QA SQL still waits for the latest backup timestamp and explicit SQL go. The combined financial SQL must be reviewed and approved separately before this rebuild.

## Verified starting point
- Summit live ledger: **817 rows / $46,534.75 Identified**.
- Preserved archive: **817 ledger rows + 3 recovery events**. Keep this archive unchanged.
- Current live recovery events: **4**, not 3. Before any reset, snapshot the complete current state separately, including the fourth event. Never discard that event merely to match the historical archive.
- Real uploads are OFF. No other practice is in scope. Existing held run `8af1b3f4` stays unchanged.

## Order
1. After approved held QA SQL, present and approve the combined deleted_at / financial FK RESTRICT / canonical identity / 90-day retention SQL with exact-current rollback and post-apply checks. The canonical rule for this operation must be Summit-scoped; other practices' ledger rows and existing sync behavior remain untouched until separately approved.
2. The user re-uploads the authoritative golden files to Summit TEST, with explicit selected-source/overlap checks. Do not assume re-upload removes earlier practice-wide inputs: verify that the new run's inputs are exactly the golden dataset. If input isolation is not yet available, stop and propose a reviewed Summit-only cleanup; do not silently include old data or touch another practice.
3. The user starts the new audit with the approved period/as-of assumptions. Verify all available golden figures, including the named Blue Cross **130 lines / $861.02**, and disclose date-sensitive differences rather than forcing totals. No rebuild from missing historical source rows is needed.
4. With fresh backup approval, preserve the old 817+3 archive and create a separate exact-current Summit snapshot of ledger/events, counts, Identified total and relevant function definitions. Check every event is covered, including events not reachable through a ledger join. Snapshot any approved resets of synthetic statuses; restore them exactly on undo.
5. Rehearse the Summit-only reset and rebuild in an explicitly rolled-back transaction. Create new ledger entries only from eligible findings/source rows of the **new run**, using practice + stable claim identity + line + finding type, not run IDs. Claim-level keys cannot be substituted by changing titles or fresh internal IDs. Aggregate findings must have an explicitly reviewed stable identity rather than fabricated line attribution. No audit-engine/dollar formulas change.
6. Show the rehearsal result and wait for approval of the **actual** count and Identified total. Do not promise the previous approximate 799/$14,250 target: a new golden run is now the authoritative source.
7. After explicit approval, perform the same bounded transaction for real, under an exclusive lock with fresh admin verification and hash-chained audit entry. Preserve the snapshots. Run the approved republish/idempotency check without releasing any held report: repeated sync/republish must add **0 lines** and leave Identified unchanged. Any report publication itself requires separate authorization.

## Before/after presentation
| State | Ledger rows | Ledger Identified | Report opportunity total | Explanation |
|---|---:|---:|---:|---|
| Current Summit | 817 | $46,534.75 | Capture the baseline report's stored total | Historical/test ledger; not assumed to reconcile to a new report |
| New run, rolled-back rehearsal | Measured | Measured | New run's stored report total | Show recoverable categories, period-vs-annualized underpayments and excluded prevention/compliance categories |
| Applied rebuild, if approved | Measured | Measured | Same new-run report total | Must match the approved rehearsal |
| Repeat sync/republish | Same count | Same Identified | Same stored report total | 0 added lines; no change to stored report dollars |

The report opportunity total and ledger Identified need not be equal: the ledger includes recoverable categories and period dollars, while the report may include annualized underpayments or prevention opportunities. Show a category-level reconciliation; never adjust either figure to make them match.

## SQL, rollback and checks to prepare before execution
- Tables involved: Summit-only `recovery_ledger`, `recovery_events`, retained `ledger_archive_20261110`, and a separate deny-by-default current-state snapshot; read the selected new `audit_runs`, `findings`, `claims`, `claim_lines`, `remits` and stored report payload. No page/theme changes.
- Full reset/rebuild SQL must carry literal Summit TEST guards, a single-flight lock, exact expected snapshot counts/fingerprints, no outbound email/Zoho, retained-report fingerprints, and before/after totals.
- Undo restores only Summit ledger/events from the exact-current snapshot and any changed function from its actual pre-apply definition; the outdated migration0041 rollback is not acceptable. Preserve both archives and the audit chain. Check FK/RESTRICT restore order before approval.
- Compare non-Summit ledger/event fingerprints before/after; require equality. Validate repeat execution adds0 lines; compare stored report payload fingerprints and all golden outcomes. If a check fails, roll back that step and stop.
- Automated tests: stable identity across two runs with different internal row IDs, different practice separation, per-finding-type separation, repeated sync0 additions, exact archive/event coverage and restore, category reconciliation, and forbidden non-Test/non-Summit execution. Disposable database tests require the approved isolated environment; unavailable tests stay explicitly blocked.

## Remaining gates
Held QA and combined SQL approval; fresh golden re-upload; proof of golden-only run inputs; new user-started run; full reviewed Summit-scoped canonical SQL and exact-current undo; rehearsal numbers; final explicit rebuild approval. No implementation or database changes are authorized by accepting this proposal alone.