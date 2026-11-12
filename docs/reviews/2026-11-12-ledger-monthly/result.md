# Fiza 12 November 2026 15:48 UTC — read-only ledger and monthly cron review

Only this review folder and roadmap entry were written. Application files, applied migration folders, database rows/functions/grants/RLS, schedules, flags, Review queue and held report8af1b3f4 were not changed. No audits, reloads, mail or publication. Real uploads freshly read OFF.

## 1. Every non-line emission path
“Non-line” means findings.claim_line_id may be NULL, NOT that no line evidence exists. Provider “yes” means supplied from a provider UUID expression; no means omitted. Closed built-in categories below, plus the two explicitly dynamic category spaces.

| Engine | Categories that may emit without claim_line_id | Provider supplied? |
|---|---|---|
| denials | denial_rate, recoverable, eligibility, prior_auth, missing_info, duplicate, credentialing, medical_necessity, timely_filing | No |
| ar | days_in_ar, ar_over_90, net_collection_rate, aged_ar | No |
| underpayment | underpaid_cpt | No; line_detail evidence carries claim lines |
| em_distribution | em_high, em_low | Yes, provider r.id |
| modifiers | mod25_rate | Yes, provider r.id |
| modifiers | global_period, laterality | No |
| ncci | ptp_indicator_0, ptp_missing_modifier | Yes, r.provider_id derived from pair lines; pairs require same provider |
| ncci | mue | No |
| exclusion | confirmed_match, pending_review | Conditional: provider subject gets subject_id; staff subject has NULL |
| enrollment | missing_npi, npi_not_found, npi_inactive, name_mismatch, taxonomy_mismatch, location_mismatch, pecos, credentialing_denials | Yes, provider p.id/r.id (missing NPI still has UUID) |
| enrollment | pre_enrollment_visits | No |
| workflow | risk_score | No |
| icd10 | unspecified_dx | Yes, provider r.id |
| icd10 | missing_dx, invalid_dx, lcd | No |
| hygiene | charge_lag | Yes, provider r.id |
| hygiene | duplicate_lines, timely_filing_risk, credit_balance, pos_mismatch, rendering_npi | No |
| specialty | Any eligible active specialty_rules.rule_key | No, even if rule internally groups by provider |
| chart_review automated | note_unavailable, ai_unavailable, diagnosis, documentation_gap | Encounter provider e.provider_id supplied; no line FK |
| chart_review automated | em_level, procedure, modifier | Encounter provider supplied; selected billed line can be missing, yielding NULL line FK |
| chart_review coder | Caller-supplied p_category, default em_level | Encounter provider supplied; INSERT omits line FK |

Specialty seeded categories: biopsy_primary_codes, premalignant_destruction, units_17003, benign_destruction, mohs_pathology, mohs_same_day_biopsy, excision_simple_repair, repair_size_review, cosmetic_vs_medical, pathology_split; medicare_hearing_aid, gy_no_secondary, hearing_aid_style, benefit_cap, hearing_aid_prior_auth, audiometry_bundling, hearing_timely_filing, paid_not_posted. The runtime rule_key space and coder p_category are not closed enums; listing seed names cannot permanently exhaust them. No raw patient findings were exported.

### Aged A/R answer
No. Live engine_ar sums latest organization-wide snapshots, including120+, and emits aged_ar without provider_id or claim_line_id. It never assigns a provider on that path. Active findings aggregate read:7 aged_ar findings,0 with provider. No name/NPI fallback should be invented.

### Scope of recovery_non_line_identity
The ledger writer admits only ar/aged_ar and ncci/ptp_missing_modifier in its non-line branch, not every category above. Aged A/R identity is [org,ar,aged_ar,practice-wide]. NCCI identity is [org,ncci,ptp_missing_modifier,provider,UUID]. Other NULL-provider categories in the inventory must NOT be pushed through this helper or added to ledger eligibility. p_npi is intentionally unused; never merge stable provider UUIDs using name/NPI guesses.

## Fresh ledger state and the 799 correction
-817 ledger rows,6 recovery events, identified amount$46,534.75 (sum of category aggregates), unchanged.
-799 current line-backed identities:43 denied+756 underpayment; none collapse further under claim_number/line_no/kind in current data.
-18 current non-line ledger rows:6 aged_ar ($13,764.00),12 NCCI ($25,705.77), historical repeated assessments.
-Latest published source run0f97dcc0 Nov6 contains1 aged_ar($2,700.00)+2 distinct-provider NCCI findings($4,491.55).
-Therefore799 is the LINE-BACKED subtotal, not a verified complete rebuilt ledger count. If those799 line identities all remain in the chosen source, plus3 non-line identities,802 is the candidate count; this is NOT a verified rebuild. Do not force799 or$14,250.

Full latest-source line projection was blocked: read connection refused EXECUTE on line_expected_allowed (42501). No grants widened or privileged fallback attempted. Another read-only diagnostic had an ambiguous engine column (42702); no write occurred. Stopped further database diagnostics; the permission-dependent projection remains unverified. Current-row count is not proof of latest-source membership/amounts.

## Step2 package — newly connected proposal, not applied
Earlier step2 writer used recovery_provider_key and rejected aged_ar. New saved step-2-writer.proposed.sql connects the reviewed recovery_non_line_identity, retaining existing amount expressions, recoverable-only categories, status protection and service-only ACL. Deterministic tie ordering is not source-agreement proof; contradictory duplicate evidence still requires isolated acceptance. A repeat sync should add0 rows, although function return counts include refreshed rows and updated_at changes.

Files:
- step-2-writer.proposed.sql: helpers, complete idempotent writer and server-only snapshot schema.
- step-2-writer.undo.sql: exact currently matching restricted writer/owner/ACL restore plus helper retirement. Catalog MD5a09f01a1d6628d8bd8ddacff16330498; recapture at application time.
- step-2-reset.proposed.sql: deliberately BLOCKED/ROLLBACK-only fresh snapshot + rebuild rehearsal, genuine admin/step-up, TEST/current published source and fingerprints. No call to report publish or Review queue.
- step-2-reset.undo.sql: historical data restore proposal, correcting erroneous66534.75 to verified46534.75; counts/events/fingerprints must be recaptured before application. Original archive817+3 is never a sufficient undo for current817+6.

Reset is NOT application-ready: financial delete triggers/foreign keys, worked/recovered/status evidence, source consistency and complete rollback must pass isolated tests. Snapshot table currently absent. Rebuilding resets current worked state unless an approved preservation mapping exists; do not commit this draft. Historical audit history is never deleted. Amounts/counts must come from exact source, not requested totals. Current proposal deliberately ends ROLLBACK. No migration number allocated; these are review artifacts, not applied migrations.

## 2. Monthly cron
Yes: existing rcm-hourly private-token path can do an atomic monthly dispatch once perUTC month; no new/converted HTTP schedule. Existing hourly24/day and minute worker already active; add a small RPC to hourly with no extra wakeups. New SQL commits month marker only when existing tick and all enqueue calls succeed. Failed transaction rolls back and retries next existing hour, not a permanently committed running flag.

Normally06:17UTC on third, not current06:00UTC:17-minute shift requiring agreement. Calendar month means successful dispatch once, previous-month data; engine retries remain queue-owned. Zero eligible/no-data still marks completed, and late data/missed whole months are not automatic catch-up.

Current tick still selects legacy plan='monitoring', not Complete. This scheduler proposal preserves that; eligibility fix needs separate approval. Existing direct runMonthlyMonitoring commits tick before enqueue and swallows enqueue failure; don't reuse that non-atomic path behind a memory guard.

Full plan/code/SQL/undo: cron-plan.md, cron-code.proposed.txt, cron.proposed.sql, cron.undo.sql. New worker-only public completion table has explicit grant/RLS; role-isolation matrix extension and synthetic concurrency/rollback acceptance required. No new secret required. Retire managed job6 using supported controls during paired publish; remove only src/routes/api/public/jobs/monitoring-monthly.ts, preserve /api/public/cron/$job. No managed credential rotation promised. Do not leave two entry points active.

## Sources and verification
- Live SELECT-only engine_ar, recovery_sync_run, monitoring_monthly_tick, call_app_job, cron_token_ok definitions; function ACL/MD5, org/month unique index, schedule metadata and aggregate ledger/findings reads.
- drizzle/migrations/0004_0008_audit_engines.sql:112–172,315–369;0007_0011a_audit_pipeline.sql:152–508;0008_0011b_audit_pipeline.sql:1–116;0018_audiology_rules.sql:13–150;0039_appeals_learning_beside_audit_apply.sql:27–84;0105_icd10_select_release_by_service_date.sql;0009_0012a_tier2.sql:193–307;0010_0012b_tier2.sql:61–70.
- src/backend/fns/monitoring.server.ts:66–98, run-audit.server.ts:700–712, src/routes/api/public/cron/$job.ts and jobs/monitoring-monthly.ts.
- Earlier reviews:2026-11-12-status,2026-11-12-followups,2026-11-12-readonly-1001,2026-11-12-cron-session-exports.

Documentation-only review: full test suite NOT rerun; no SQL runtime/isolated reset/concurrency/hosted delivery tests. Last recorded1016PASS/19SKIP is historical, not this task's result. Offline structural review only. Build log last entry buildOK. No secrets read or needed. No code/database/scheduler/flag/engine/RLS/report changes, email, retry or publication.
