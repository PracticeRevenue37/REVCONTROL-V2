-- Read-only regression: run with the database read tool; no fixtures are persisted.
WITH fixture AS (
  SELECT 'CLM50140' || i AS claim_number, i AS claim_id, j AS id,
         'biopsy-' || i AS patient_hash, DATE '2026-01-01' AS dos,
         '11102' AS cpt, '{}'::text[] AS modifier_key, 'test-npi' AS rendering_npi
  FROM generate_series(1, 8) i CROSS JOIN generate_series(1, 2) j
  UNION ALL
  SELECT 'CLM' || (501420 + i * 2 + j), 100 + i * 2 + j, 100 + i * 2 + j,
         'cross-' || i, DATE '2026-01-01', '99214', '{}'::text[], 'test-npi'
  FROM generate_series(1, 6) i CROSS JOIN generate_series(0, 1) j
), ranked AS (
  SELECT fixture.*,
    dense_rank() OVER (PARTITION BY patient_hash, dos, cpt, modifier_key, rendering_npi ORDER BY claim_number, claim_id) AS claim_rank,
    row_number() OVER (PARTITION BY patient_hash, dos, cpt, modifier_key, rendering_npi, claim_id ORDER BY id) AS line_rank
  FROM fixture
), duplicates AS (
  SELECT * FROM ranked WHERE claim_rank > 1 AND line_rank = 1
)
SELECT 'six cross-claim copies' AS rule, count(*) = 6 AS pass, count(*) AS actual FROM duplicates
UNION ALL
SELECT 'same-claim biopsies excluded', count(*) = 0, count(*) FROM duplicates WHERE cpt = '11102'
UNION ALL
SELECT 'eight biopsy claims retained', count(*) = 8, count(*) FROM (
  SELECT claim_id FROM fixture WHERE cpt = '11102' GROUP BY claim_id HAVING count(*) = 2
) biopsies;