# Summit status-preserving supersession — proposal only

Keep all 817 rows, all 799 line-backed rows, nine not_pursued rows and ten events. Only fifteen explicitly reviewed, unworked identified non-line rows change status. No amount, timestamp, evidence, source, claim, remit, finding or report changes. Shared stats exclude superseded records, while recovery_list retains history.

Identity: organization + engine + category; NCCI additionally uses the finding provider UUID. Worked means non-identified status or any recovery event. Worked row wins; otherwise latest finding assessment timestamp, then ledger creation timestamp and UUID provide deterministic ties. Abort and review if multiple worked rows exist in a group; never supersede worked/event-bearing or not_pursued rows.

Before/after active rows and Identified: aged A/R 6/$13,764 -> 1/$2,700; NCCI 12/$25,705.77 -> 2/$4,491.55; 799 line-backed rows/$7,064.98 unchanged. Total active 817/$46,534.75 -> 802/$14,256.53; fifteen rows/$32,278.22 stay as superseded history. In-progress NCCI remains $4,253.67 identified and $4,253.67 recorded recovered amount; status remains in_progress, not recovered. Nine not_pursued rows/$488.80 remain included under existing Identified convention.

Preview companion required before approval: add Superseded to RecoveryStatus, label and empty transition list; history rows read-only; active monthly/category/CSV totals must exclude superseded and history exports clearly retain them. No companion app changes have been built for this proposal. The existing sync writer can add another assessment on a future run; recurring reconciliation needs a separately reviewed extension, not a hidden engine change.

SQL is review-only and not a migration file. Execute only after Fiza's separate go, refreshing fingerprints if data changes. Tool execution must split DDL and row updates without dropping transactional/baseline guarantees; do not paste this mixed transaction into a DDL-only migration tool. Undo refuses any later ledger/event/function changes and preserves audit-log history.
