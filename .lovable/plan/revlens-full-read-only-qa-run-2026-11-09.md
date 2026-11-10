# REVLENS full read-only QA run

## Goal and approval

Use the uploaded project-specific checklist as the acceptance checklist. This is testing and reporting only, not permission to fix anything. Wait for **go** before running checks.

## Safety boundary

- No application code, tables, policies, migrations, settings, secrets, switches or pages changed; no publishing.
- Shared/live database access is SELECT only. Never run write tests there, even with rollback. Summit is read-only: no uploads, audit starts, appeals actions or deletions.
- Write-dependent tests run only on a verified disposable database or approved isolated staging environment; missing isolation means BLOCKED. Inspect test setup and outbound effects before executing suites.
- No emails, support tickets, Zoho tasks, alerts, reference reloads or queue starts. Do not sign in with guessed credentials, mint replacement sessions or bypass two-step checks.
- No patient data or secrets in screenshots, logs or report. Mask emails. Do not extract active credential values to check configuration.
- Preserve current switch values. The checklist expects existing free_report_trim ON; report actual values without turning anything on or off.

## Checks to run

1. **Readiness and baseline:** verify the intended database target and real-upload switch using safe reads; inspect current instructions, QA scripts, CI configuration and latest roadmap counts (648 passed / 4 skipped recorded). If real uploads are ON, stop and report the house-rule blocker. Locate available disposable/staging targets without printing credentials.
2. **Build/code, B1–B5:** inspect current automatic build/typecheck evidence, run lint without fixes, run migration-copy tests and inspect available browser build files for private-key exposure without printing matched values. Do not manually run Lovable builds or typechecks; missing current production/typecheck/bundle evidence is BLOCKED, not a pass based on preview compilation.
3. **Automated tests, T1–T9:** run safe existing main/Bun/parser-fuzz/upload/Tier 2/plan/auth/email tests. Compare passed/skipped counts with the recorded baseline. Run role isolation and golden engines only on the disposable stack after verifying no production fallback; report any skipped table or unavailable environment separately.
4. **Golden audit:** read the latest completed Summit audit and compare all authoritative figures from docs/golden_expected.json, including 130 underpayment lines / $861.02, six duplicates versus eight two-primary-biopsy cases. Report a metric table and stored engine durations. Check for later engine/input changes; if present, mark the golden audit out of date and assign manual M10, without starting an audit.
5. **Database health, D1–D14:** read security policies/grants, fixed function search paths and caller guards, private buckets, Test practice classification, staff authenticator verification counts, active admin count, work ages/queue depths, available hash-chain evidence, alerts, plan completeness and switches. Use SELECT-only evidence; unavailable integrity verification is BLOCKED rather than invoking a mutating procedure. Report conflicts with checklist expectations without changing approved access rules.
6. **Operations, O1–O8:** inspect read-only live health, masked 24-hour email counts, AI success/failure and prompt/model metadata, authoritative retirement dates, reference loads, SAM completion, scheduler history and fixed-code errors. Health OK is not proof of provider connectivity. A maximum of one tiny synthetic Anthropic ping is allowed only if an authorized, isolated path cannot create alerts or other prohibited writes; otherwise mark the ping BLOCKED. No chart text or report summary generation.
7. **Security, S1–S7:** run fresh security and deep scans plus dependency scan without managing findings. Check published page/API headers, HTTPS redirect, public Turnstile configuration, intended public endpoint access and exposed-file/source-map responses. Validate response contents, not just status codes. Report SheetJS checks and limitations explicitly.
8. **Screen checks:** inspect public pages and existing fully intercepted synthetic QA/report fixtures at 390/1024/1440 in light/dark/system. Prevent external writes and outbound services. Label synthetic checks separately from genuine signed-in persistence and permissions; unavailable real sessions are BLOCKED.

## Deliverable

One QA report in Files with Karachi date/time, passed/failed/blocked totals, section tables for B/T/golden/D/O/S, precise evidence, severity and suggested fixes (unapplied), comparison with the last run, and all unchecked items.

Finish the report with the complete **M1–M25 manual checklist**, each Due or OK last on a user-confirmed date. State Summit manual appeal/recovery instructions conflict with its golden-only reservation and require separate approval/isolated TEST practice; do not perform them. No automatic alerts or uploads for manual checks.

## Known limits

The companion general website-QA skill is unavailable here; do not claim its unspecified checks ran. Disposable database access, GitHub evidence, authentic sign-in and provider/DNS configuration may remain blocked. No test results are claimed by this plan.

## Technical scope

- Application tables/pages changed: none. SQL to apply: none. New tests/features: none.
- Evidence: existing tests, SELECT-only metadata/aggregate queries, public GET requests, available automatic build logs and privacy-safe browser artifacts.
- Keep the original uploaded checklist unchanged; write only planning/reporting records and temporary QA artifacts.
