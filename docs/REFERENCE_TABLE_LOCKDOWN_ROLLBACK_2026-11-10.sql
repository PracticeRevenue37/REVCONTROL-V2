-- Rollback for 0138 reference/rule table lockdown. Not applied.
drop policy specialty_rules_read on public.specialty_rules;
create policy specialty_rules_read on public.specialty_rules for select to authenticated using (true);
drop policy fix_templates_read on public.fix_templates;
create policy fix_templates_read on public.fix_templates for select to authenticated using (true);
create policy ref_leie_read on public.ref_leie for select to authenticated using (true);
create policy ref_mpfs_read on public.ref_mpfs for select to authenticated using (true);
create policy ref_ncci_mue_read on public.ref_ncci_mue for select to authenticated using (true);
create policy ref_ncci_ptp_read on public.ref_ncci_ptp for select to authenticated using (true);
create policy ref_carc_rarc_read on public.ref_carc_rarc for select to authenticated using (true);
create policy ref_em_benchmarks_read on public.ref_em_benchmarks for select to authenticated using (true);
create policy ref_hcpcs_read on public.ref_hcpcs for select to authenticated using (true);
create policy ref_icd10_read on public.ref_icd10 for select to authenticated using (true);
create policy ref_lcd_codes_read on public.ref_lcd_codes for select to authenticated using (true);

-- Before-snapshot, run 8af1b3f4 (taken 10 Nov 2026 15:2x UTC, service read):
--   44 findings; title|detail|fix_recommendation md5 0e3eade0fa499b383a88c0a02fc5af70
--   report payload md5 e238a071ac2efa815becdacd1610d7cc
-- After applying 0138, re-run the same query; both hashes must match.
