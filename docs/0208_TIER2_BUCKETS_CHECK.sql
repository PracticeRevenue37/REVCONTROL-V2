-- 0208 read-only checks for run ca156e39 (run after 0208 is applied; nothing here changes data).
-- Run each SELECT on its own in the SQL editor: the editor shows only the last result of a run.
-- Statement 3 gives the count per bucket for run ca156e39. Statements 4 and 5 give the scorecard rows after and before.


-- 1. Findings before 0208, by their old direction (from the backup).
SELECT 'before' AS side, b.row_data->>'direction' AS direction, count(*) AS findings, round(sum((b.row_data->>'dollar_impact')::numeric), 2) AS usd
  FROM public.tier2_0208_backup b WHERE b.run_id = 'ca156e39-0521-4008-a27a-b92f8334924d' AND b.kind = 'finding'
 GROUP BY 2 ORDER BY 2;

-- 2. Findings after 0208, by direction (all statuses except QA-rejected).
SELECT 'after' AS side, fi.direction::text AS direction, count(*) AS findings, round(sum(fi.dollar_impact), 2) AS usd
  FROM findings fi WHERE fi.run_id = 'ca156e39-0521-4008-a27a-b92f8334924d' AND fi.engine = 'chart_review' AND fi.status <> 'qa_rejected'
 GROUP BY 2 ORDER BY 2;

-- 3. COUNT PER BUCKET for run ca156e39 after 0208. "final" = accepted or edited by QA (what the scorecards use).
SELECT coalesce(fi.evidence->>'bucket', '(no bucket)') AS bucket, count(*) AS findings,
       count(*) FILTER (WHERE fi.status IN ('qa_accepted', 'qa_edited')) AS final_findings,
       round(sum(fi.dollar_impact), 2) AS usd
  FROM findings fi WHERE fi.run_id = 'ca156e39-0521-4008-a27a-b92f8334924d' AND fi.engine = 'chart_review' AND fi.status <> 'qa_rejected'
 GROUP BY 1 ORDER BY 1;

-- 4. Scorecard rows after 0208, per provider (the same figures the web report and the print copy show).
SELECT pr.full_name, s.lines_reviewed, s.accuracy_pct, s.overcode_pct, s.undercode_pct,
       s.same_fee_pct, s.documentation_gap_pct, s.not_priced_pct, s.documentation_gap_sample_usd, s.not_priced_lines
  FROM provider_scores s JOIN providers pr ON pr.id = s.provider_id
 WHERE s.run_id = 'ca156e39-0521-4008-a27a-b92f8334924d' ORDER BY pr.full_name;

-- 5. Scorecard rows before 0208 (from the backup).
SELECT b.row_data->>'provider_id' AS provider_id, b.row_data->>'lines_reviewed' AS lines_reviewed, b.row_data->>'accuracy_pct' AS accuracy_pct,
       b.row_data->>'overcode_pct' AS overcode_pct, b.row_data->>'undercode_pct' AS undercode_pct
  FROM public.tier2_0208_backup b WHERE b.run_id = 'ca156e39-0521-4008-a27a-b92f8334924d' AND b.kind = 'provider_score';
