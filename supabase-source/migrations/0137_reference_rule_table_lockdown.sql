DO $$ BEGIN
  IF (SELECT value FROM public.engine_settings WHERE key='uploads.accept_real') IS DISTINCT FROM 'false'::jsonb THEN RAISE EXCEPTION 'REAL_UPLOADS_NOT_OFF'; END IF;
  IF (SELECT md5(string_agg(concat_ws('|',id::text,title,detail,fix_recommendation),'|' ORDER BY id)) FROM public.findings WHERE run_id::text LIKE '8af1b3f4%') IS DISTINCT FROM '9c3a7ba46e22eddf42e1bf8067660091' THEN RAISE EXCEPTION 'FINDING_BASELINE_CHANGED'; END IF;
  IF (SELECT md5(payload::text) FROM public.reports WHERE id='31f488e5-1a18-4c81-af4d-ccdf88b9dfa5') IS DISTINCT FROM 'e238a071ac2efa815becdacd1610d7cc' THEN RAISE EXCEPTION 'REPORT_BASELINE_CHANGED'; END IF;
END $$;
drop policy specialty_rules_read on public.specialty_rules;
create policy specialty_rules_read on public.specialty_rules for select to authenticated using (public.is_admin());
drop policy fix_templates_read on public.fix_templates;
create policy fix_templates_read on public.fix_templates for select to authenticated using (public.is_admin());
drop policy ref_leie_read on public.ref_leie;
drop policy ref_mpfs_read on public.ref_mpfs;
drop policy ref_ncci_mue_read on public.ref_ncci_mue;
drop policy ref_ncci_ptp_read on public.ref_ncci_ptp;
drop policy ref_carc_rarc_read on public.ref_carc_rarc;
drop policy ref_em_benchmarks_read on public.ref_em_benchmarks;
drop policy ref_hcpcs_read on public.ref_hcpcs;
drop policy ref_icd10_read on public.ref_icd10;
drop policy ref_lcd_codes_read on public.ref_lcd_codes;
DO $$ BEGIN
  IF (SELECT count(*) FROM public.findings WHERE run_id::text LIKE '8af1b3f4%') <> 44 OR (SELECT md5(string_agg(concat_ws('|',id::text,title,detail,fix_recommendation),'|' ORDER BY id)) FROM public.findings WHERE run_id::text LIKE '8af1b3f4%') IS DISTINCT FROM '9c3a7ba46e22eddf42e1bf8067660091' THEN RAISE EXCEPTION 'FINDING_TEXT_CHANGED'; END IF;
  IF (SELECT md5(payload::text) FROM public.reports WHERE id='31f488e5-1a18-4c81-af4d-ccdf88b9dfa5') IS DISTINCT FROM 'e238a071ac2efa815becdacd1610d7cc' THEN RAISE EXCEPTION 'REPORT_TEXT_CHANGED'; END IF;
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename IN ('ref_leie','ref_mpfs','ref_ncci_mue','ref_ncci_ptp','ref_carc_rarc','ref_em_benchmarks','ref_hcpcs','ref_icd10','ref_lcd_codes') AND permissive='PERMISSIVE' AND cmd IN ('SELECT','ALL')) THEN RAISE EXCEPTION 'REFERENCE_READ_POLICY_REMAINS'; END IF;
END $$;