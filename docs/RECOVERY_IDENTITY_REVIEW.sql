-- SELECT ONLY. No merge or financial recalculation. Amount/title similarity is NOT proof of identity.
WITH candidate AS (
 SELECT org_id,engine,category,kind,count(*) rows,count(DISTINCT run_id) runs,
 min(identified_amount) smallest,max(identified_amount) largest,sum(identified_amount) identified_before
 FROM public.recovery_ledger WHERE claim_line_id IS NULL
 GROUP BY org_id,engine,category,kind HAVING count(*)>1
)
SELECT count(*) candidate_groups,coalesce(sum(rows),0) candidate_rows,
 coalesce(sum(identified_before),0) candidate_identified,
 NULL::numeric identified_after,
 'Needs engineering review: member identity, payment history and aggregate overlap must be proven' status
FROM candidate;

-- Proposed structural changes, not application SQL:
-- recovery_ledger: canonical identity, merged_into_id (RESTRICT), no duplicate physical deletion.
-- recovery_observations: org, ledger, run, finding, observed amounts/baseline and source provenance.
-- recovery_payment_evidence: immutable source transaction identity, adjustments/reversals and allocation.
-- New table creation MUST include explicit grants followed by RLS and per-role policies/matrix probes.
-- No recovery_sync_run/_recovery_stats/list/export function can safely switch yet:
-- old A/R/NCCI aggregates have no verified member identity; remits snapshots cannot recreate overwritten cash.
-- Full normalization/merge SQL is blocked pending disposable evidence and a lossless transaction-ingestion design.
-- Do not apply partial columns/indexes or enable canonical_recovery as a substitute.