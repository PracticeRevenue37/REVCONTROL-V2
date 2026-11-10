# Data quality safeguards — preserve audit dollars

## Existing foundation

Provider NPI validation, duplicate-provider cleanup, payer confirmation, all listed row warnings, run quality snapshots, Upload Center/Run Status/report boxes and masked CSV already exist. Reuse these rather than add another checker or screen.

Gaps to close: test NPIs are gated by a setting rather than a mandatory staging boundary; duplicate enforcement is active-provider-only and vulnerable to concurrent inserts; merge can silently skip conflicting references; reference checks use current ICD data and suppress unavailable checks; required-column diagnostics and standalone printable quality coverage need verification.

Read-only check confirms `uploads.accept_real` OFF. Nothing was changed.

## Build

1. **Providers:** retain NPI check-digit validation; require NPI for billing providers, including inactive ones when edited under the new rule. Prevent the same NPI twice within a practice, with exact error “This NPI is already added”, including concurrent requests. Known placeholder NPIs require both trusted staging configuration and existing allowlist permission; production must reject them even if the allowlist setting is enabled. Display the existing warning. Do not rewrite historical provider rows automatically.
2. **Safe admin cleanup:** reuse Duplicate providers screen and authorized merge. Require fresh two-step confirmation; preview reference counts and merge conflicts. Same-practice/same-NPI only; transaction either completes safely or refuses with a clear remedy. Never swallow reference conflicts, delete claim lines, recalculate dollars or rewrite finished-report totals/evidence. Block with “needs engineering review” when historical dependencies cannot be preserved safely. Append the existing hash-chain audit event. This reconciles provider identity, not claim deduplication.
3. **Post-parse checks:** reuse SQL quality helpers and parser diagnostics. Report missing required columns, DOS after the checking date or strictly older than three calendar years, zero/negative charge, payment above billed, missing reference codes, duplicate lines and unmatched provider. Preserve the approved six cross-claim duplicate definition, same-claim biopsy separation, modifier handling and X12-overlap preference. No new filtering/removal/rounding in engine inputs; malformed required data retains existing safe parser rejection.
4. **Code/reference coverage:** check ICD-10 against existing verified service-date release tables without touching diagnosis engine SQL. Use existing CPT/HCPCS coverage without inventing historic datasets. Missing reference coverage shows “Not checked — reference unavailable”, never silently passes or labels all codes invalid. Store checked coverage with the snapshot; if full checks cannot run, do not claim a verified pass score.
5. **Payer mapping:** reuse current suggestions and owner-confirmation controls, validate selection server-side against the existing standard list, preserve raw source names and payer IDs. Do not automatically reclassify payer type or change fee/contract matching or audit estimates. Unconfirmed mapping remains a separate task excluded from the score, as previously agreed.
6. **Truthful score:** retain the existing 0–100 SQL line pass-rate formula: distinct flagged lines counted once, divided by total claim lines, rounded down; payer confirmation excluded. The 1,913/98% text is an example, not a new acceptance threshold. New runs snapshot score, counts, top issues, coverage and checking time once; finished snapshots remain immutable. Missing references show score unavailable/incomplete rather than an invented score. Upload Center shows current data; Run Status, report and PDF show that run’s stored snapshot.
7. **Only required data blocks:** retain missing claims/payment/A/R required-file checks, zero claim lines and missing billed values. Required columns block only when required data cannot be supplied by another successfully parsed source; optional mapping must not block. Dates, nonpositive charges, overpayments, unknown codes and duplicates warn only. Preserve existing monthly publication review/hold rules; a quality warning does not change audit math or bypass review.
8. **Web/PDF/CSV:** reuse existing Data quality box and existing components/spacing exactly. Pass the same snapshot into the standalone printable RCM report as well as web/print views. Show factual line count, pass percentage and top issues. CSV exports no patient names/raw account identifiers, only masked references and fixed issue descriptions; retain tenant/PHI permission and fail closed if required download logging fails. Historical report export must not imply current-upload issues belong to its frozen snapshot; label any current-data export clearly.
9. **Default-OFF rollout:** add `data_quality_hardening` using existing Product controls and preserve old behavior while OFF. Keep all new switches OFF; no publish. Existing provider/quality protections remain active. Preserve plan limits and existing Free summary/detail restrictions. Heavy checking uses the existing bounded background workflow, not long page requests.

## Tables, pages and files

- Reuse `providers`, `provider_locations`, `payers`, `files`, `audit_runs.data_quality`, existing reference tables and audit log. No duplicate score table or new patient store.
- One additive migration, if required, for provider/quality/mapping/merge helpers and necessary concurrency enforcement; no existing RLS changes, engine SQL changes, golden edits or destructive cleanup. Show complete SQL/object/grant inventory before execution. Do not add a unique constraint until existing duplicates can be preserved safely; use serialized validation if needed.
- Pages/components: `ProvidersEditor.tsx`, existing `ProviderDuplicates.tsx`, `DataQuality.tsx`, Upload Center, Run Status, Report, shared report payload/RCM print copy and report renderer only where needed. No theme/global CSS/shared UI/color/font/spacing edits.
- Tests: existing data-quality, NPI, upload readiness, source/duplicate and report tests; disposable SQL provider/quality checks and role isolation matrix; guarded synthetic staging upload acceptance. Update `docs/PROJECT_RECORD.md`, roadmap and architecture rules.

## Approval and safety gates

1. Wait for **go** on this plan before implementation.
2. Before database changes: backup request → **backup done** → full proposed SQL/touched objects → separate **go**. Earlier queue/monitoring approvals do not authorize this migration.
3. Use a separate synthetic staging/Upload Lab practice for planted rows and provider merges, never Summit golden inputs or real client data. Isolated staging target is currently absent; no live substitute.
4. Existing finished reports, engine SQL/math, all 13 checks, existing RLS and Summit 130 lines/$861.02 remain locked. No automatic remediation or audit starts.

## Verification

- Full test suite with passed/failed/skipped/blocked counts.
- Concrete rules: valid/invalid NPI and check digit; billing NPI required; same-practice duplicate/concurrent insert rejection; other-practice same NPI allowed; staging placeholders warn and production rejects; merge authorization, atomic conflict refusal and immutable finished-report totals.
- Planted synthetic rows cover every issue; today vs tomorrow and exact three-year boundary; zero/negative amounts and paid above billed; service-date ICD reference/coverage; distinct flagged-line denominator; exactly six golden duplicates and no same-claim biopsy misclassification; required vs optional columns; payer owner confirmation and invalid selection.
- SQL isolation matrix preserves detail-vs-summary privileges (sales summary-only), cross-practice denial, authorized admin merge and masked logged downloads.
- Real staging upload → persisted warnings → readiness decision → run snapshot → web/PDF readback, with CSV privacy and formula-injection checks. Existing web/PDF snapshots must agree. Missing coverage must never read “passed all checks”.
- Golden engine suite unchanged, including all expected figures; styling diff zero and existing views checked at 390/1024/1440 in all themes.

## Current blockers / not done

Only review/planning records changed. No application implementation, migration, provider merge, uploads, tests, switch activation or publication. Staging upload/golden/RLS acceptance needs an isolated target and authorized synthetic accounts; queue and monitoring work remain independently paused at their backup gates.
