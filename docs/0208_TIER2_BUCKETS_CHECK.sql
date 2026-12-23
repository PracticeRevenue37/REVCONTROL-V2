-- 0208 read-only checks for run ca156e39 (run after 0208 is applied; nothing here changes data).
-- Run each SELECT on its own in the SQL editor: the editor shows only the last result of a run.
-- Statements 1 and 2 compare findings by direction and by bucket before and after. Statements 3 and 4 compare the scorecard rows.

-- Before and after, for review: findings by old direction, then by new bucket, then per provider.
SELECT 'before' AS side, b.row_data->>'direction' AS direction, count(*) AS findings, round(sum((b.row_data->>'dollar_impact')::numeric), 2) AS usd
  FROM public.tier2_0208_backup b WHERE b.run_id = 'ca156e39-0521-4008-a27a-b92f8334924d' AND b.kind = 'finding'
 GROUP BY 2
UNION ALL
SELECT 'after', fi.direction::text, count(*), round(sum(fi.dollar_impact), 2)
  FROM findings fi WHERE fi.run_id = 'ca156e39-0521-4008-a27a-b92f8334924d' AND fi.engine = 'chart_review' AND fi.status <> 'qa_rejected'
 GROUP BY 2;
SELECT 'after' AS side, fi.evidence->>'bucket' AS bucket, count(*) AS findings, round(sum(fi.dollar_impact), 2) AS usd
  FROM findings fi WHERE fi.run_id = 'ca156e39-0521-4008-a27a-b92f8334924d' AND fi.engine = 'chart_review' AND fi.status <> 'qa_rejected'
 GROUP BY 2 ORDER BY 2;
SELECT 'before' AS side, b.row_data->>'provider_id' AS provider_id, b.row_data->>'accuracy_pct' AS accuracy_pct,
       b.row_data->>'overcode_pct' AS overcode_pct, b.row_data->>'undercode_pct' AS undercode_pct,
       b.row_data->>'overcode_sample_usd' AS overcode_sample_usd, b.row_data->>'overcode_risk_usd' AS overcode_risk_usd,
       b.row_data->>'undercode_sample_usd' AS undercode_sample_usd
  FROM public.tier2_0208_backup b WHERE b.run_id = 'ca156e39-0521-4008-a27a-b92f8334924d' AND b.kind = 'provider_score'
UNION ALL
SELECT 'after', ps.provider_id::text, ps.accuracy_pct::text, ps.overcode_pct::text, ps.undercode_pct::text,
       ps.overcode_sample_usd::text, ps.overcode_risk_usd::text, ps.undercode_sample_usd::text
  FROM provider_scores ps WHERE ps.run_id = 'ca156e39-0521-4008-a27a-b92f8334924d';
