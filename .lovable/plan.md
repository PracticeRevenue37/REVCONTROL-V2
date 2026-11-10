# Lock rule, fix-text and reference tables to admins and the server

No change until you say OK. Nothing is published. No change to audit SQL, the 13 checks, audit math, the Summit golden test, or any switch.

## What reads each table today

| Table | Read in the browser by | Read by the server | What breaks if locked |
|---|---|---|---|
| specialty_rules | Admin > Engine settings (admin only) | Audit engine functions (they run with owner rights) | Nothing. Admins keep reading it. |
| fix_templates | Admin > Engine settings (admin only) | Audit engine and report building | Nothing. Practices already get fix text inside their stored findings and reports. |
| ref_leie | none | Exclusion check and reload jobs | Nothing |
| ref_mpfs, ref_ncci_mue, ref_ncci_ptp, ref_carc_rarc, ref_em_benchmarks, ref_hcpcs, ref_lcd_codes | none | Audit engine functions | Nothing |
| ref_icd10 | none | Chart review (uses the server key) | Nothing |
| ref_datasets, ref_sam, ref_icd10_releases, ref_reload_runs | Admin > Reference data | already admin only | Not changed |

Checked: no screen outside Admin reads these tables. The report pages only show the version labels already saved inside each report. No database view depends on them. The only database function that runs with the caller's rights reads ref_datasets, which isn't changing.

## The change (migration 0138, applied after your OK and a backup)

```sql
-- specialty_rules, fix_templates: admins only (server key bypasses this)
drop policy specialty_rules_read on public.specialty_rules;
create policy specialty_rules_read on public.specialty_rules for select to authenticated using (public.is_admin());
drop policy fix_templates_read on public.fix_templates;
create policy fix_templates_read on public.fix_templates for select to authenticated using (public.is_admin());

-- ref_ tables: server only (no browser read policy)
drop policy ref_leie_read on public.ref_leie;
drop policy ref_mpfs_read on public.ref_mpfs;
drop policy ref_ncci_mue_read on public.ref_ncci_mue;
drop policy ref_ncci_ptp_read on public.ref_ncci_ptp;
drop policy ref_carc_rarc_read on public.ref_carc_rarc;
drop policy ref_em_benchmarks_read on public.ref_em_benchmarks;
drop policy ref_hcpcs_read on public.ref_hcpcs;
drop policy ref_icd10_read on public.ref_icd10;
drop policy ref_lcd_codes_read on public.ref_lcd_codes;
```
Existing `security_session_max` limits stay. Grants stay as they are, so the server keeps working.

## Rollback (saved next to it, not applied)

```sql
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
```

## Tests

1. Add these 11 tables to tests/sql/role_isolation_matrix.sql: practice owner, practice member, coder and sales read 0 rows; admin reads all rows of specialty_rules and fix_templates.
2. A same-text check, run in one rolled-back transaction before and after the change: for the latest Summit TEST run, compare the finding titles, fix text and report text as a practice owner. Before must equal after.
3. Full test suite. The audit engine and the 13 checks are untouched.

Limit: the role matrix needs a disposable database (Docker), which isn't available here, so step 1 is written but can only run in CI. Step 2 runs on the live database inside a rolled-back transaction.

## Deep scan
The scan is running now. Its findings, with severity and file or table, come after it ends.
