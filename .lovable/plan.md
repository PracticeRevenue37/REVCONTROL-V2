# Audit report Overview redesign with clickable metrics

Plan only. No SQL applied, nothing published. Uploads must remain OFF; work stops if `uploads.accept_real` is ON.

## What the practice will see
1. Overview page in this order: header (practice, run date, claim date range, payer/date filters, Export PDF, Re-run audit), three insight cards, four KPI groups, denials by root cause, denials/underpayments by payer, recommended fixes queue (reviewer approval required), appeals tracker.
2. Each number links to a Claims behind this number page with: claim ID, DOS, payer, provider, billed, paid, balance, status, denial code, masked patient, and Export CSV. The URL contains only the audit ID and metric key.
3. The underpayments drill-down shows claim, CPT, payer, provider, billed, fee schedule rate (NP at 85%), paid and variance.
4. The main dashboard shows four headline numbers that link to the same page: clean claim rate, denial rate, Days in A/R and missing payments.
5. The Overview stays behind a new feature flag. It is ON for Test organizations and OFF for real ones until approved. Other report sections, print layout and existing report numbers stay unchanged.

Out of scope: Ask AI, AI confidence, corrective actions, chart coding audit.

## Step 1: read-only verification before any SQL is final
I will reproduce each Az target from the saved run in read-only queries and report matches or differences before asking for go:

| Metric | Target | Known risk |
|---|---|---|
| Clean claim (first-time) | 72.9%, 836/1,147, $185,055 | Need the "first pass, no rejection/denial" rule confirmed |
| Rejection | 6.02%, 69, $14,840, 11 open | Existing supplemental metric, should match |
| Denial | 13.6%, 139/1,022, $24,595, 193 lines | The denominator is 1,022, not 1,147. I assume it means adjudicated claims with an 835 response, and will confirm |
| PC ratio | 47.7%, $120,244.20/$252,315 | The numerator is not the $102,189.95 paid. I assume paid plus patient responsibility and will check |
| Days in A/R | 62.7 | Need to confirm the formula (A/R ÷ average daily charges over the claim span) |
| Adjustments | $88,712.90 = CO-45 $83,232.90 + write-offs $5,480 | Uses the existing per-CAS classification |
| Underpayments | $0 | Matches the existing report |
| Missing payments | $14,665 / 66 | 34/$7,290 no-response + 11 rejected-open + 21 denied-open. Will confirm that the remainder is exactly the denied-open claims |
| Not recoverable | 16 / $3,765 | Written-off denials |

Any metric that cannot match is reported with the reason. Its definition is not adjusted to force a match.

## Step 2: database (proposed 0189, shown in full before go)
- Store the metric snapshot inside the existing `reports.payload` under a new `overview_v1` key. The value is written by the existing report-insert trigger path, and only for flagged organizations. It holds numbers only (counts, dollars, percentages and per-payer/per-CARC aggregates), with no claim IDs or PHI. Historical reports are not rewritten, so older reports show the current Overview fallback with the message "Re-run audit to see this view."
- New table `report_metric_claims(report_id, metric_key, claim_id, claim_line_id, amount)`, filled in the same transaction. It freezes drill-down membership so the list always matches the number. RLS is enabled and forced: SELECT only through `is_member(org_id)` plus PHI permission. Writes are only possible through the trigger (SECURITY DEFINER), and the cascade follows the report row.
- New RPC `report_metric_claims_page(p_report uuid, p_metric text, p_offset int, p_limit int)` (SECURITY DEFINER, `search_path=public`). It checks the published report, the viewer's own practice, the feature flag and the current-version rule, and returns masked rows. EXECUTE is granted to authenticated only.
- New feature flag `report.overview_v1`, with rollout set to Test organizations only.
- MD5 baseline guards (same pattern as 0185/0186/0188) stop the migration if any live function it replaces has changed. An undo block is included but not run.
- Engine functions, audit math, the 13 checks, existing RLS and the Summit golden are not touched. The SQL only reads the tables engines already populate.

Draft SQL outline (full exact text is produced after Step 1 confirms the formulas):
```text
DO $$ guard md5(pg_get_functiondef('<report snapshot trigger fn>')) = '<live>' $$;
CREATE TABLE public.report_metric_claims (...);  ALTER ... ENABLE/FORCE RLS;
CREATE POLICY rmc_select ON public.report_metric_claims FOR SELECT TO authenticated
  USING (public.is_member(org_id) AND public.can_see_phi(org_id));
REVOKE ALL ...; GRANT SELECT ... TO authenticated;
CREATE FUNCTION public._overview_v1_compute(p_run uuid) RETURNS jsonb ... SECURITY DEFINER;
CREATE OR REPLACE FUNCTION <snapshot trigger fn> ... (adds overview_v1 when feature_enabled)
CREATE FUNCTION public.report_metric_claims_page(...) ...;
INSERT INTO feature_flags ... ON CONFLICT DO UPDATE;
INSERT INTO audit_log via audit_chain_insert (hash-chained);
```

## Step 3: files
- New: `src/components/report/OverviewV1.tsx`, `src/pages/portal/MetricClaims.tsx`, route `src/routes/portal.report.$reportId.claims.$metric.tsx`, `src/lib/overview-metrics.ts` (key list and labels only).
- Changed: `ReportView.tsx` (renders OverviewV1 when the snapshot exists), the dashboard home (four headline links), `report-to-rcm.ts` / print and the server PDF (Overview block from the same snapshot), and `tests/sql/role_isolation_matrix.sql` (new table and RPC).
- Mirror: `supabase-source/migrations/0189_*.sql`, byte-identical.

## Test plan
- Unit tests: metric-key mapping, and that every card links only to the audit ID plus metric key.
- Golden tests: extend the Az offline golden to assert every target above, with each number equal to the sum and count of its drill-down rows. The Summit golden (130 lines / $861.02) stays unchanged.
- SQL: rollback-only probes showing that another practice, a coder outside the assignment and a non-PHI user all get zero rows, that the real-org flag is OFF, and that nothing is committed.
- Browser: synthetic route interception at 390/1024/1440 in light/dark. Every number opens the claim list, and CSV export masks patients.
- The full Vitest suite and build must pass.

## Decisions needed from Fiza
- Confirm the denial denominator (1,022) and the PC ratio numerator ($120,244.20) definitions, or approve the ones Step 1 finds.
- Older reports: show the fallback message (proposed), or no change.
