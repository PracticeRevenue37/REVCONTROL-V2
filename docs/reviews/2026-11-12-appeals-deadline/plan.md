# Appeals deadline plan — not applied

## Current calculation and verified Summit projection

The estimate is hybrid: installed `appeal_workbench(uuid)` computes expected payment, standard/learned row estimates and days_left in SQL. `src/lib/appeals/totals.ts` totals eligible expected payments and applies the rate once, rounding at the end. Preserve that rounding order; do not sum rounded row estimates.

Read-only projection at fixed12 Nov2026 date, current standard rate0.5, exact installed category/row predicates:
- Current open estimate: $1,952.27.
- One expired open row: expected57.00 ×0.5 = $28.50.
- Proposed counted estimate: **$1,923.77**.
- Separate line: **Past deadline: $28.50, not counted**.

An initial investigative SELECT used incorrect category names and returned an incomplete762.73 subtotal; discarded. Corrected SELECT used the installed appeal_letter_category mapping and existing sum-before-rate rounding, reproducing1,952.27 and1,923.77. No money or rows changed.

## SQL proposal and stop

`proposed.sql` is the full function replacement. Only two CASE predicates change: past-deadline row `estimate` and `standard_estimate` become null. `expected`, rates, amounts, days_left, visibility, status, tenant permissions, signature and grants remain unchanged. Null deadline remains counted; deadline today is not passed; deadline before database current_date is passed. No engine or report-payload changes.

Exact live undo: `undo.sql`, fingerprint b22760a7bdf5f665d42684cb35d14920. Owner postgres, EXECUTE authenticated/service_role, none PUBLIC/anon. `proposed.diff` shows both changed lines. Definition transcription hash checked against live. No SQL executed or SQL acceptance tested. Fresh backup and explicit SQL go required before application.

## Paired UI plan after approval

1. In shared `AppealsWorkbench.tsx` (practice and admin callers), use server days_left<0 for a **Deadline passed** badge on desktop and mobile rows. Keep the row's normal status badge.
2. Existing `appealTotals(openRows)` respects null standard_estimate and therefore excludes expired rows after SQL. Partition past rows separately and use their unchanged expected/default_rate with existing roundCents sum-before-rate calculation for the displayed past amount; exclude timely_filing as today. Closed rows never count in either open estimate.
3. Add a plain separate line **Past deadline: $X, not counted** below the estimate; learned-rate estimate excludes the same rows. Avoid claiming the live estimate still equals an immutable saved report.
4. Keep Generate letter/Regenerate available. Both desktop/mobile actions go through the existing shared generate handler. For past-deadline rows, show an explicit warning before continuing: **The filing deadline has passed. The payer may reject this appeal.** Require Continue or Cancel, not disable generation.
5. Do not alter existing table visibility/filter predicates, statuses, reports, saved appeal letters or CSV amounts. Already-created expired appeals stay visible as today; this task does not widen the workbench to expired denials lacking an appeal.

Files planned: `src/components/appeals/AppealsWorkbench.tsx`, `src/lib/appeals/totals.ts` only if a small reusable totals helper is needed, existing Appeals totals tests and a synthetic deadline test. SQL mirror only after approved application. No new schema, RLS, theme, letter template or audit-engine changes.

## Synthetic acceptance plan

- Fixed clock12 Nov2026: deadline10 Nov excluded; deadline12 Nov included; missing deadline included. Assert1,952.27−28.50=1,923.77 using the project's rounding order, plus non-half-cent cases.
- Timely-filing stays excluded, closed appeals excluded, learned rate follows same eligibility, past subtotal reported separately.
- SQL disposable test: expected/rates remain intact; only estimate eligibility null changes; same role/tenant denials; saved report payload fingerprints identical.
- 390/1024/1440 synthetic UI: past badge, correct totals/separate line, warning Continue generates via existing handler, Cancel emits no request, normal Generate unchanged.
- Full intended suites after implementation; current tests not run because this is proposal-only.

## Risk and rollback

SQL and UI need coordinated deployment. Old UI excludes null estimates after SQL but would not yet show the past subtotal/warning. Existing saved reports remain frozen and may differ from today's live estimate.

Restore `undo.sql` and the paired UI revision if explicitly approved. Reports and audit calculations are untouched, so no report/data rollback needed. Letter generation intentionally remains available; a generic missing-info template currently says submitted before deadline, so its late-filing wording requires separate review rather than silently changing existing legal/template content here.

No application changes, migration, flag changes, real audit, generation, activation or publication. Stop at SQL review as requested.