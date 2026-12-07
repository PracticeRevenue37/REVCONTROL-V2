-- Row count per copied reference table vs Lovable Cloud on 2026-12-07 (LEIE/SAM come from loaders, not listed).
SELECT t, n, expected, CASE WHEN n = expected THEN 'OK' ELSE 'DIFF' END FROM (VALUES
  ('ref_carc_rarc', (SELECT count(*) FROM public.ref_carc_rarc), 1623),
  ('ref_clfs', (SELECT count(*) FROM public.ref_clfs), 2243),
  ('ref_datasets', (SELECT count(*) FROM public.ref_datasets), 12),
  ('ref_em_benchmarks', (SELECT count(*) FROM public.ref_em_benchmarks), 72),
  ('ref_hcpcs', (SELECT count(*) FROM public.ref_hcpcs), 8770),
  ('ref_icd10', (SELECT count(*) FROM public.ref_icd10), 98403),
  ('ref_icd10_release_codes', (SELECT count(*) FROM public.ref_icd10_release_codes), 393178),
  ('ref_icd10_releases', (SELECT count(*) FROM public.ref_icd10_releases), 4),
  ('ref_lcd_codes', (SELECT count(*) FROM public.ref_lcd_codes), 133589),
  ('ref_mpfs', (SELECT count(*) FROM public.ref_mpfs), 9684),
  ('ref_ncci_mue', (SELECT count(*) FROM public.ref_ncci_mue), 15212),
  ('ref_ncci_ptp', (SELECT count(*) FROM public.ref_ncci_ptp), 803709),
  ('ref_vaccines', (SELECT count(*) FROM public.ref_vaccines), 153)
) AS v(t, n, expected) ORDER BY t;
