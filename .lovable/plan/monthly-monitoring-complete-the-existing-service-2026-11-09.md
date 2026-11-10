# Monthly monitoring — complete the existing service

## Scope and existing coverage

- Keep **Free Audit / Essentials / Complete**, as selected. Monthly monitoring stays in Complete, with the existing admin plan setting, fresh two-step approval and hash-chained activity log. No billing work.
- Reuse `organizations`, `audit_runs`, `monthly_metrics`, `monitoring_alerts`, `monitoring_no_data`, the audit queue, Trends and Alert centre, shared email templates and Zoho task delivery. No second monitoring framework or new tables by default.
- The active monthly schedule is **06:00 UTC on the 3rd**. It queues the previous calendar month; managed delivery can start about 30 seconds after that minute. Do not add another recurring job.
- Existing high-alert, data-quality-below-90 and exclusion holds remain. Practice metrics/alerts and outbound follow-ups remain publication-gated. TEST/non-production never sends email or Zoho tasks.

## Changes to build

1. Verify effective monitoring definitions, then correct only monitoring orchestration gaps: the source tick still selects legacy `monitoring`, so Complete eligibility needs coverage. Require genuinely new relevant data for the previous month, preserve linked Tier 1 runs and one run per practice/month, and use the existing one-job queue.
2. Recompute underpayment monitoring and detection after the month's engine results exist, before the existing review/publish decision. Underpayment dollars must come from that run's unchanged engine output, not a replacement calculation.
3. Complete rule coverage for all five requested metrics, including practice score derived through the existing score calculation. Evaluate adverse changes over the prior six calendar months, never include the current month. Preserve current minimum-history safeguards; two months prove a target/spike rule, not six-month statistical evidence.
4. Preserve existing thresholds: payer denial rise **at least 4 percentage points**, or crossing its 5% target; A/R 35 days; net collections 96%; practice score 80. More-than-2-SD is strictly greater, not equal. Keep supported CARC/CPT/payer drivers and existing actions; display unavailable evidence honestly rather than inventing a cause.
5. Reuse existing Trends charts (up to 12 months), targets and Alert centre. Make only necessary additive/data-handling corrections. No theme, colors, fonts, spacing, global CSS or shared UI changes.
6. Keep the monthly email link-only with no PHI/dollars; high-alert sales tasks use the linked Zoho connection only after publication. Verify idempotent delivery, suppression and safe missing-connection status.
7. Gate newly added monitoring behavior with an admin product switch **default OFF**, respecting Complete entitlement and existing Unlock behavior. Do not change existing switches or enable it for acceptance on a shared backend.

## Database approval gate

- Verify whether monitoring metric constraints/functions need additive changes for score support and scheduling compatibility. Existing audit engine SQL, all 13 checks, audit math, existing RLS and Summit golden inputs/results are locked.
- Before any database change: request a fresh backup, show the **complete proposed SQL and touched objects**, and wait for a separate **go**. Plan approval alone does not authorize a migration.
- Expected objects: monitoring-only functions and metric constraints; existing table permissions/publication predicates remain unchanged. If a new table proves necessary, it must have explicit grants, deny-by-default role/tenant access and isolation-matrix coverage.

## Tests and acceptance

- Save exact synthetic expected answers first, in a separate disposable TEST practice; do not reuse or alter Summit golden data.
- Two consecutive months: **40 claim lines each**, **1 then 7 denied** for one fictional payer → **2.5% then 17.5%**, **+15 points**, expected high alert. Six new denials use **CARC 197 / CPT 99213**: assert driver count, previous count and authorization-check action. Both months must appear in the existing charts.
- Separate six-month fixture tests: strictly greater than 2-SD, equality boundary, insufficient history, zero variance, target crossing and adverse direction; score uses existing scoring, no invented financial inputs.
- SQL/queue tests: Complete eligibility, Free/Essentials exclusion, prior-month dates, new-data/no-data cases, previous-run linkage, rerun/concurrency idempotency, post-engine underpayment detection, review holds and publish-gated visibility. Extend existing SQL isolation coverage only where needed.
- Delivery tests: no TEST/non-production outbound requests, no patient fields or dollar amounts, one published-month summary and one high-alert task without replay duplicates.
- Synthetic browser checks: 390/1024/1440 in all themes, chart month visibility, driver/action, held vs published visibility. Run full local suites and disposable CI golden/isolation tests; list pass/fail/skips and changed files/migrations.

## Limitations and stop conditions

- Disposable CI/staging is not currently verified here. Prepare and run local synthetic tests where possible, but do not claim end-to-end acceptance without the isolated database and signed-in staging flow.
- Missing prerequisites or failed tests are reported, not replaced with live/Summit mutations. No publishing, switch activation, paid-provider changes or engine changes.
