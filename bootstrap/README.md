# Fresh-database bootstrap (new Supabase project)

Builds the schema as of migration 0191 on an EMPTY Supabase project without replaying 0000–0191 (0135, 0137, 0169, 0178 and 0187 need Cloud TEST rows). Lovable Cloud is not touched: no existing migration, journal entry or mirror changes.

## Files
| Order | File | Made where | Contents |
|---|---|---|---|
| 0 | `00_extensions.sql` | repo | pgcrypto, uuid-ossp, pg_cron, pg_net, pgmq, supabase_vault |
| 0.5 | `05_prepare.sql` | repo | creates `app_private` (owner-only, as on Cloud) and clears Supabase's ALL-to-anon default privileges before the baseline |
| 1 | `10_baseline.sql` | **your laptop**, from the Lovable export | schema-only `public` + `app_private` (tables, functions, policies, triggers, grants) |
| 2 | `20_seed_config.sql` | repo (generated read-only from Cloud) | global config rows only, see classification |
| 3 | `30_platform_objects.sql` | repo | new random cron token (enabled=false, placeholder host), pgmq queue, realtime publication, auth.users sign-up trigger, 3 private buckets, storage.objects policies, default privileges, all 7 schedules |
| 4 | `40_journal_seed.sql` | repo | marks 0000–0191 applied (sha256 per file, refuses a non-empty journal) |
| 5 | `drizzle-kit migrate` | laptop | applies 0192 and later |
| 6 | reference copy | laptop | see Reference data |
| 7 | `verify.sql` + `verify_new_only.sql` | laptop | diff against `expected_verify.txt`; new-project-only checks (schedules, cron_config without token, journal, flags) |

## Windows PowerShell (PostgreSQL client tools of the same major version as the server, zstd support)
All working files (export, `baseline_raw.sql`, `10_baseline.sql`, `ref_*.sql`, `verify_new.txt`) live in `C:\rc-migration`, never in the repo (`bootstrap/10_baseline.sql` is git-ignored).
```powershell
# 0. Lovable: More > Database > Manage > Settings > Export data -> C:\rc-migration\export.backup
Set-Location C:\rc-migration
$env:PGPASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR((Read-Host 'New DB password' -AsSecureString)))
# Session pooler is the primary connection (the direct host is IPv6-only). Host from Connect > Session pooler. Port 5432, never 6543.
$env:PGHOST='aws-0-<region>.pooler.supabase.com'; $env:PGPORT='5432'; $env:PGUSER='postgres.<NEW_REF>'; $env:PGDATABASE='postgres'; $env:PGSSLMODE='require'
$B='<path to repo>\bootstrap'

# Pre-flight: same major version as Cloud (17; Cloud is 17.6 on 2026-12-07) and an empty public schema.
if ((psql -X -At -c "show server_version_num").Substring(0,2) -ne '17') { throw 'server major version differs from Cloud (17)' }
if ((psql -X -At -c "select count(*) from pg_tables where schemaname='public'") -ne '0') { throw 'public is not empty' }

# 1. Baseline (schema only, no rows). Drop the Lovable-internal role, supabase_admin default privileges and CREATE SCHEMA public.
pg_restore -l export.backup | Select-String 'SCHEMA - app_private'   # must print one line
pg_restore --schema-only --no-owner -n public -n app_private -f baseline_raw.sql export.backup
# Write with LF (Set-Content writes CRLF, which puts \r into function bodies and breaks verify section 3). Expected size on Cloud's 2026-12-07 export: 1,190,073 bytes.
$lines = Get-Content baseline_raw.sql | Where-Object { $_ -notmatch 'sandbox_exec' -and $_ -notmatch '^CREATE SCHEMA public;' -and $_ -notmatch '^ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin' }
[IO.File]::WriteAllText("$PWD\10_baseline.sql", ($lines -join "`n") + "`n", [Text.UTF8Encoding]::new($false))
(Get-Item 10_baseline.sql).Length
# Only privilege lines may not name these roles; function bodies legitimately mention supabase_admin.
if (Get-Content 10_baseline.sql | Where-Object { $_ -match '^\s*(GRANT|REVOKE|ALTER DEFAULT PRIVILEGES)\b' -and $_ -match 'sandbox_exec|supabase_admin' }) { throw 'baseline privileges still mention sandbox_exec or supabase_admin' }

# 2-4. Apply in order (the baseline takes 10-15 minutes over the session pooler), each in one transaction, stop on first error
foreach ($f in "$B\00_extensions.sql","$B\05_prepare.sql","$PWD\10_baseline.sql","$B\20_seed_config.sql","$B\30_platform_objects.sql","$B\40_journal_seed.sql") {
  psql -X -q -1 -v ON_ERROR_STOP=1 -f $f; if ($LASTEXITCODE) { throw "$f failed" } }

# 5. Later migrations (0192+). Run from the repo root, where drizzle.config.ts lives, not from the export folder.
Push-Location "$B\.."
$env:LOVABLE_DB_MIGRATION_URL = "postgresql://$($env:PGUSER):$([uri]::EscapeDataString($env:PGPASSWORD))@$($env:PGHOST):5432/postgres?sslmode=require"
bunx drizzle-kit migrate
Pop-Location

# 7. Verify
psql -X -q -At -F ' | ' -f "$B\verify.sql" > verify_new.txt
Compare-Object (Get-Content "$B\expected_verify.txt" | Select-Object -Skip 1) (Get-Content verify_new.txt)
psql -X -q -At -F ' | ' -f "$B\verify_new_only.sql"   # 7 schedules, cron_config enabled=false + token length 64, journal 192 rows, accept_real false, flags with allow-list 0
Remove-Item Env:PGPASSWORD, Env:LOVABLE_DB_MIGRATION_URL
```
Expected differences: extension versions and the `supabase_vault` version; `public.rls_auto_enable()` with its 4 function grants and the `ensure_rls` event trigger (Supabase-managed on new projects); `pg_graphql` (and its version) if the new project has it enabled — the app never calls `/graphql/v1`, it uses only supabase-js REST/RPC, auth and storage; Supabase-managed storage triggers (section 5 `storage`) on a different Supabase release. Everything in `public`, `app_private`, policies, normalized grants (section 7), RLS, pgmq, realtime and buckets must match. If 0192+ ran on the new project, compare against an expected file regenerated at that migration.

`cron_config` stays `enabled=false` until the new host is live; then set `base_url` (docs/PORTABILITY.md). The token is generated on the new database and never copied.

## Reference data (no Cloud credentials needed)
Copy the static tables from the same export. LEIE and SAM are refilled by their loaders once the host is live.
```powershell
# ICD-10 releases first: release codes reference them.
pg_restore --data-only --no-owner -t ref_icd10_releases -f ref_1.sql export.backup
pg_restore --data-only --no-owner -t ref_carc_rarc -t ref_clfs -t ref_datasets -t ref_em_benchmarks -t ref_hcpcs -t ref_icd10 -t ref_icd10_release_codes -t ref_lcd_codes -t ref_mpfs -t ref_ncci_mue -t ref_ncci_ptp -t ref_vaccines -f ref_2.sql export.backup
psql -X -v ON_ERROR_STOP=1 -1 -f ref_1.sql; psql -X -v ON_ERROR_STOP=1 -1 -f ref_2.sql
psql -X -q -At -F ' | ' -f "$B\ref_counts.sql"   # every line must end in OK
# ref_clfs and ref_vaccines have FORCE ROW LEVEL SECURITY; the copy works because postgres has BYPASSRLS on Supabase.
```
Cloud row counts on 2026-12-07:

| Table | Cloud rows | Method |
|---|---|---|
| ref_carc_rarc | 1623 | copy from export (loader needs the original CMS file) |
| ref_clfs | 2243 | copy from export (loader needs the original CMS file) |
| ref_datasets | 12 | copy from export (loader needs the original CMS file) |
| ref_em_benchmarks | 72 | copy from export (loader needs the original CMS file) |
| ref_hcpcs | 8770 | copy from export (loader needs the original CMS file) |
| ref_icd10 | 98403 | copy from export (loader needs the original CMS file) |
| ref_icd10_release_codes | 393178 | copy from export (loader needs the original CMS file) |
| ref_icd10_releases | 4 | copy from export (loader needs the original CMS file) |
| ref_lcd_codes | 133589 | copy from export (loader needs the original CMS file) |
| ref_leie | 80634 | loader downloads (monthly-leie) |
| ref_mpfs | 9684 | copy from export (loader needs the original CMS file) |
| ref_ncci_mue | 15212 | copy from export (loader needs the original CMS file) |
| ref_ncci_ptp | 803709 | copy from export (loader needs the original CMS file) |
| ref_sam | 133879 | loader downloads (daily-sam) |
| ref_vaccines | 153 | copy from export (loader needs the original CMS file) |

After the host is live, run Admin > Reference > LEIE reload, or wait for `rcm-monthly-leie`, and let `daily-sam` run. Expect counts near the Cloud figures, since they depend on the current OIG/SAM files.

## Feature flags (seed values)
| Flag | Cloud (enabled / rollout / allow-list size) | Seed |
|---|---|---|
| adjustments_log | true / 0 / 8 | true / 0 / empty |
| ai_connection_test | true / 100 / 0 | true / 100 / empty |
| billing | false / 0 / 0 | false / 0 / empty |
| call_requests | true / 0 / 1 | true / 0 / empty |
| changes_0186 | true / 0 / 8 | true / 0 / empty |
| chart_review_ai | true / 100 / 0 | true / 100 / empty |
| feedback | true / 100 / 0 | true / 100 / empty |
| free_report_trim | true / 100 / 0 | true / 100 / empty |
| quick_wins | false / 0 / 0 | false / 0 / empty |
| release_notes | true / 100 / 0 | true / 100 / empty |
| report_history | true / 100 / 0 | true / 100 / empty |
| report_overview_v1 | true / 0 / 8 | true / 0 / empty |
| status_page | false / 0 / 0 | false / 0 / empty |
| summit_demo | true / 0 / 1 | true / 0 / empty |
| supplemental_audit | true / 0 / 0 | true / 0 / empty |

Flags with rollout 0 and an empty allow list reach no organization on the new project (they were Test-org-only on Cloud).

## Table classification (all 141 public tables)
Everything not seeded or copied is excluded, including every organization, profile, payer (payers are per-organization: 39 rows, all Cloud test practices), claim, report, ledger, audit_log and security-state row.

| Table | Cloud rows | Class | Bootstrap action |
|---|---|---|---|
| action_items | 0 | tenant / test / operational | exclude |
| adjustment_line_reviews | 0 | tenant / test / operational | exclude |
| adjustment_reviews | 0 | tenant / test / operational | exclude |
| ai_reviews | 26 | tenant / test / operational | exclude |
| ai_summary_calls | 14 | tenant / test / operational | exclude |
| appeal_status_events | 4 | tenant / test / operational | exclude |
| appeals | 4 | tenant / test / operational | exclude |
| ar_snapshots | 125 | tenant / test / operational | exclude |
| assistant_usage | 7 | tenant / test / operational | exclude |
| audit_job_runs | 264 | tenant / test / operational | exclude |
| audit_log | 4569 | tenant / test / operational | exclude |
| audit_runs | 19 | tenant / test / operational | exclude |
| baa_acceptance_details | 5 | tenant / test / operational | exclude |
| baa_agreements | 6 | tenant / test / operational | exclude |
| call_request_email_leases | 1 | tenant / test / operational | exclude |
| call_requests | 1 | tenant / test / operational | exclude |
| chart_notes | 20 | tenant / test / operational | exclude |
| claim_lines | 9602 | tenant / test / operational | exclude |
| claim_versions | 232 | tenant / test / operational | exclude |
| claims | 5167 | tenant / test / operational | exclude |
| column_mappings | 0 | tenant / test / operational | exclude |
| connection_files | 0 | tenant / test / operational | exclude |
| connections | 0 | tenant / test / operational | exclude |
| contract_benchmarks | 0 | tenant / test / operational | exclude |
| contract_line_calculations | 28443 | tenant / test / operational | exclude |
| contract_medicare_rates | 0 | config/global | none (empty on Cloud) |
| conversion_events | 16 | tenant / test / operational | exclude |
| cpt_frequency | 0 | tenant / test / operational | exclude |
| crm_sync_log | 21 | tenant / test / operational | exclude |
| deletion_requests | 0 | tenant / test / operational | exclude |
| denials | 777 | tenant / test / operational | exclude |
| education_sessions | 0 | tenant / test / operational | exclude |
| email_outbox | 423 | tenant / test / operational | exclude |
| engine_job_attempts | 203 | tenant / test / operational | exclude |
| engine_jobs | 204 | tenant / test / operational | exclude |
| engine_settings | 40 | config/global | seed (20_seed_config.sql) |
| enterprise_accounts | 0 | tenant / test / operational | exclude |
| enterprise_clients | 0 | tenant / test / operational | exclude |
| enterprise_memberships | 0 | tenant / test / operational | exclude |
| enterprise_pdf_links | 0 | tenant / test / operational | exclude |
| enterprise_webhook_deliveries | 0 | tenant / test / operational | exclude |
| enterprise_webhook_events | 0 | tenant / test / operational | exclude |
| enterprise_webhooks | 0 | tenant / test / operational | exclude |
| exclusion_checks | 224 | tenant / test / operational | exclude |
| exclusion_clearances | 7 | tenant / test / operational | exclude |
| feature_flags | 15 | config/global | seed (20_seed_config.sql) |
| fee_schedules | 252 | tenant / test / operational | exclude |
| files | 361 | tenant / test / operational | exclude |
| findings | 823 | tenant / test / operational | exclude |
| fix_templates | 30 | config/global | seed (20_seed_config.sql) |
| free_audit_fingerprints | 0 | tenant / test / operational | exclude |
| free_audit_reviews | 0 | tenant / test / operational | exclude |
| help_articles | 6 | config/global | seed (20_seed_config.sql) |
| invitations | 1 | tenant / test / operational | exclude |
| ledger_archive_20261110 | 820 | tenant / test / operational | exclude |
| locations | 7 | tenant / test / operational | exclude |
| mfa_pending_setups | 0 | tenant / test / operational | exclude |
| mfa_recovery_codes | 50 | tenant / test / operational | exclude |
| mfa_reset_approvals | 0 | tenant / test / operational | exclude |
| monitoring_alerts | 0 | tenant / test / operational | exclude |
| monitoring_dispatch_months | 2 | tenant / test / operational | exclude |
| monitoring_no_data | 0 | tenant / test / operational | exclude |
| monthly_metrics | 45 | tenant / test / operational | exclude |
| npi_lookups | 6 | tenant / test / operational | exclude |
| ops_alert_state | 60 | tenant / test / operational | exclude |
| org_assignments | 2 | tenant / test / operational | exclude |
| organization_api_keys | 0 | tenant / test / operational | exclude |
| organization_sso | 0 | tenant / test / operational | exclude |
| organizations | 10 | tenant / test / operational | exclude |
| overturn_rates | 0 | tenant / test / operational | exclude |
| partner_brands | 0 | tenant / test / operational | exclude |
| patient_ar_snapshots | 0 | tenant / test / operational | exclude |
| payer_contracts | 0 | tenant / test / operational | exclude |
| payers | 39 | tenant / test / operational | exclude |
| plan_features | 9 | config/global | seed (20_seed_config.sql) |
| plan_settings | 3 | config/global | seed (20_seed_config.sql) |
| profiles | 11 | tenant / test / operational | exclude |
| prompt_regressions | 1 | config / global | seed (active chart_review v4 gate row only) |
| prompt_versions | 6 | config/global | seed (20_seed_config.sql) |
| provider_locations | 12 | tenant / test / operational | exclude |
| provider_scores | 2 | tenant / test / operational | exclude |
| providers | 17 | tenant / test / operational | exclude |
| qa_review_sessions | 57 | tenant / test / operational | exclude |
| qa_reviews | 35 | tenant / test / operational | exclude |
| questionnaire_questions | 16 | config/global | seed (20_seed_config.sql) |
| questionnaire_responses | 4 | tenant / test / operational | exclude |
| recovery_events | 26 | tenant / test / operational | exclude |
| recovery_ledger | 1275 | tenant / test / operational | exclude |
| recovery_limits | 0 | tenant / test / operational | exclude |
| ref_carc_rarc | 1623 | reference (public CMS/OIG/SAM) | copy or loader (see below) |
| ref_clfs | 2243 | reference (public CMS/OIG/SAM) | copy or loader (see below) |
| ref_datasets | 12 | reference (public CMS/OIG/SAM) | copy or loader (see below) |
| ref_em_benchmarks | 72 | reference (public CMS/OIG/SAM) | copy or loader (see below) |
| ref_hcpcs | 8770 | reference (public CMS/OIG/SAM) | copy or loader (see below) |
| ref_icd10 | 98403 | reference (public CMS/OIG/SAM) | copy or loader (see below) |
| ref_icd10_release_codes | 393178 | reference (public CMS/OIG/SAM) | copy or loader (see below) |
| ref_icd10_releases | 4 | reference (public CMS/OIG/SAM) | copy or loader (see below) |
| ref_lcd_codes | 133589 | reference (public CMS/OIG/SAM) | copy or loader (see below) |
| ref_leie | 80634 | reference (public CMS/OIG/SAM) | copy or loader (see below) |
| ref_leie_staging | 0 | loader bookkeeping | exclude (rebuilt by loaders) |
| ref_mpfs | 9684 | reference (public CMS/OIG/SAM) | copy or loader (see below) |
| ref_ncci_mue | 15212 | reference (public CMS/OIG/SAM) | copy or loader (see below) |
| ref_ncci_ptp | 803709 | reference (public CMS/OIG/SAM) | copy or loader (see below) |
| ref_reload_runs | 42 | loader bookkeeping | exclude (rebuilt by loaders) |
| ref_sam | 133879 | reference (public CMS/OIG/SAM) | copy or loader (see below) |
| ref_sam_staging | 0 | loader bookkeeping | exclude (rebuilt by loaders) |
| ref_vaccines | 153 | reference (public CMS/OIG/SAM) | copy or loader (see below) |
| rejection_events | 69 | tenant / test / operational | exclude |
| release_notes | 0 | config/global | none (empty on Cloud) |
| remits | 8806 | tenant / test / operational | exclude |
| report_metric_claims | 5010 | tenant / test / operational | exclude |
| report_publish_locks | 1 | tenant / test / operational | exclude |
| report_view_receipts | 50 | tenant / test / operational | exclude |
| reports | 31 | tenant / test / operational | exclude |
| sample_encounters | 20 | tenant / test / operational | exclude |
| scrub_batches | 0 | tenant / test / operational | exclude |
| scrub_claims | 0 | tenant / test / operational | exclude |
| scrub_evaluations | 0 | tenant / test / operational | exclude |
| scrub_events | 0 | tenant / test / operational | exclude |
| scrub_lines | 0 | tenant / test / operational | exclude |
| scrub_payer_policies | 0 | tenant / test / operational | exclude |
| security_events | 731 | tenant / test / operational | exclude |
| security_login_state | 62 | tenant / test / operational | exclude |
| security_rate_buckets | 189 | tenant / test / operational | exclude |
| security_revoked_sessions | 1 | tenant / test / operational | exclude |
| security_session_activity | 157 | tenant / test / operational | exclude |
| security_session_proofs | 61 | tenant / test / operational | exclude |
| server_errors | 2257 | tenant / test / operational | exclude |
| signup_attempts | 12 | tenant / test / operational | exclude |
| specialty_rules | 21 | config/global | seed (20_seed_config.sql) |
| staff_mfa_state | 5 | tenant / test / operational | exclude |
| staff_roster | 12 | tenant / test / operational | exclude |
| status_incidents | 0 | config/global | none (empty on Cloud) |
| summit_demo_batches | 0 | tenant / test / operational | exclude |
| support_messages | 3 | tenant / test / operational | exclude |
| support_tickets | 2 | tenant / test / operational | exclude |
| sync_runs | 0 | tenant / test / operational | exclude |
| system_connection_requests | 2 | tenant / test / operational | exclude |
| tier2_cancel_reasons | 0 | tenant / test / operational | exclude |
| upload_batches | 22 | tenant / test / operational | exclude |
| upload_limit_overrides | 0 | tenant / test / operational | exclude |

## Schedules created by 30_platform_objects.sql
Four commands come from migrations 0030/0041/0045/0048. The three schedules not in migrations, `rcm-hourly` -> `call_app_job('hourly')`, `rcm-monthly-leie` -> `call_app_job('monthly-leie')` and `staff-mfa-check` -> `check_staff_mfa_removals()`, are inferred from the app's job router and 0024/0025. Cloud's scheduler table cannot be read from Lovable, so confirm them with verify.sql section 9 on the new project.
