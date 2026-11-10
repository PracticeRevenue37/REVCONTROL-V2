# Canonical recovery — plan only

No SQL, merge, payment change or switch activation is authorized here.

## Verified Summit baseline

Read-only on 10 November 2026: **817 ledger rows; Identified $46,534.75; stored recovered $4,253.67; 18 rows without a claim-line ID**. Latest stored published report headline: **$22,357.90**, published 6 November 2026 at 16:21:47 UTC. Stored recovered amounts are not newly verified 835 evidence. Report headline includes annualized/prevention categories and must not be forced to equal ledger period dollars.

**After merge: undetermined**, not zero and not the report headline. Missing identities for aggregate rows and overwritten historical payment snapshots prevent a defensible lossless projection today.

## Proposed identity and preservation

1. Canonical key: organization + stable claim identity + stable line identity + finding type. Run ID is provenance, not identity. Never match by title, amount alone, patient name or same CPT alone.
2. Reuse ledger rows; add a provenance/history link from each old run/finding/ledger ID to the chosen canonical row. Preserve all original rows until the merge is reversible; no destructive cleanup.
3. Build a manifest of proven duplicate groups with every event, appeal, remit reference and status. Aggregate findings require proven constituent identities; unknown membership blocks that group as **Needs engineering review**.
4. Preserve evidence snapshots and event IDs. Repoint references only inside one transaction; deduplicate payments only by proven immutable payment identity, never by identical amounts. Conflicting statuses require recorded evidence-based resolution, not latest timestamp alone.
5. A new run updates the canonical current assessment and appends old assessment history without adding another line. Identified is the current assessment, not the sum of repeated runs. Paid/reversed/partial status follows preserved 835 evidence, never manual recovery dollars.
6. Produce a SELECT-only before/after projection by finding type, duplicate group and practice, showing Identified and payment evidence counts beside the latest immutable report total. Require zero missing/reassigned-to-another-practice evidence before approval.

## Rollback and acceptance

- Capture exact schema/ACL/functions and complete affected-row/event manifests after a verified backup. Restore row values and all reference mappings transactionally; preserve newly appended audit events.
- Rehearse within a rollback-only synthetic transaction after separate SQL approval. No outbound services, report publishing or storage deletion.
- Tests: same-key repeat-run idempotency; different practices/lines/types stay distinct; aggregate ambiguity refuses; every payment/event survives; partial/cumulative/reversal evidence unchanged; appeal history unchanged; exports and dashboard match canonical sums; published report payloads byte-identical; unauthorized roles denied.
- Keep canonical recovery OFF until implementation and these checks pass. Engine SQL, all 13 checks, dollar rules and golden inputs remain locked.