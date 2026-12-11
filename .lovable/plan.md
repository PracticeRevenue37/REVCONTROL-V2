# Fix five bugs in the new Overview report (Cedar Grove TEST)

Nothing was changed. Findings come from read-only checks of the repo and of report `39b00d5b…` (run `895a62a2…`, period 2026-05-27 to 2026-11-30).

Two choices are open (asked separately). The plan is written with the recommended answer for each; the other answer is noted where it applies.

## 1. Overview shows Total A/R $0 "as of Not available"

Cause, confirmed: the Overview picks the newest A/R aging upload dated on or before the audit period end. Cedar Grove's only aging upload is dated 2026-12-09 and the period ends 2026-11-30, so the Overview finds nothing and saves $0, no date and 0 days. The A/R aging section uses a different rule (newest upload, any date), which is why it shows $26,740.

Change (database function `_overview_v1_compute`, new migration 0193):
- Pick the aging upload the same way the A/R section does: the newest one for the practice. Same change for the patient-balance lookup three lines below.
- Days in A/R (recommended): show the figure the A/R check already saved for this run (40.7) instead of recomputing it. Today the Overview divides by average daily charges over the whole 188-day period, which would give 73.1 once A/R is found. Two different numbers under the same name on one report is the bug in waiting. The on-screen caption and PDF caption change to match ("gross charges in the last 90 days").
  - Other answer: keep the Overview's own calculation; it will read 73.1 beside 40.7 in the A/R section.

No audit check, finding, score or dollar opportunity changes. Only which aging upload the Overview summary reads.

## 2. "A/R reconciliation write-off $16,745" and Adjustments $32,849.40

Confirmed it disappears. The write-off line is: billed − insurance paid − patient responsibility − contractual (CO-45) − open insurance A/R, never below zero. With A/R read as $0 that left $16,745. With the real $26,740 it is $16,745 − $26,740, which is below zero, so it becomes $0.

Expected on a new run after fix 1:
- A/R reconciliation write-off: $0.00
- Adjustments: $16,104.40 (contractual CO-45 only, 238 claims)
- Total A/R: $26,740.00 as of 2026-12-09

No extra change needed. One display tidy-up: when the write-off is $0, hide that line instead of printing "$0.00" (`OverviewV1.tsx`, `report-to-rcm.ts`).

## 3. "Prepared by: REVLENS automated audit"

Every remaining REVLENS text a user can see:

| Where | File | Change |
|---|---|---|
| Report Overview sign-off (screen) | `src/components/report/OverviewV1.tsx` line 160 | "RevControl automated audit" |
| Report PDF sign-off | `src/lib/report-to-rcm.ts` line 316 | "RevControl automated audit" |
| Browser tab title, Claims recovery page | `src/routes/app.claims-recovery.tsx` line 13 | "Claims recovery · RevControl" |

Checked and clean: email templates, database functions, engine settings, the saved report itself, and the server PDF header (it takes the brand name from configuration). Not user-facing and left alone: old launch notes (`LAUNCH_SCAN.md` etc.), test fixtures, the logo file name `revlens-logo.png`, and a test-only email address.

## 4. E/M level distribution says "No issues found / OK"

Cause, confirmed: the check ran, found no peer benchmark, saved each provider as "no benchmark" and raised no finding. The PDF table only looks at "did the check run and are there findings", so it printed OK.

Display change (`src/lib/report-to-rcm.ts`, `guidelineRows`): for the E/M row, when no provider was actually compared against a benchmark, print "No CMS peer benchmark for this specialty" with status "Not enough data". Same wording on the web Coding tab, which today shows an empty comparison for "no benchmark" providers (`src/components/report/Coding.tsx`).

Can a Family medicine benchmark be added? It is already loaded. The CMS 2024 table in the database has "family practice" (CMS's name for the specialty); the practice profile says "Family medicine", and the check matches names exactly. Figures for established patients: 99212 1.21%, 99213 30.25%, 99214 63.29%, 99215 4.40%.

Recommended: in migration 0193, make the E/M check treat "family medicine" as "family practice" (a one-line name match, no threshold or formula change). Effect on a new Cedar Grove run: both providers get compared; Amelia Testford (64.0% top two vs 67.7%) is within range; Dr Bilal Sampleton (29.4% vs 67.7%) may be flagged as billing lower levels than peers if the check has a low-side rule. I read the high-side rule only.
  - Other answer: display fix only; Family medicine keeps saying "Not enough data" until you decide.

## 5. Same table printed twice in the PDF

Cause, confirmed: in `src/lib/report-to-rcm.ts`, "What was checked" (line 566) already contains every row of "Rule-by-rule review" (line 627–634), plus the A/R, denials, workflow and supplemental rows.

Change: remove the "Rule-by-rule review" section. "What was checked" stays, since it is the fuller table. Update the PDF page-count expectations in tests.

## Do existing saved reports change?

- Saved figures: no. Nothing rewrites a stored report. The current Cedar Grove report keeps $0 A/R and the $16,745 write-off; a new audit is needed to see fixes 1, 2 and the E/M match.
- Wording and layout (items 3, 4 display, 5): yes, on screen and in any PDF generated afterwards, because that text comes from the app, not from the saved report. PDFs already stored are not regenerated. If you need old reports to keep "REVLENS" and the duplicate table, say so and I will key the new wording to the Overview version instead.

## Files

- `src/components/report/OverviewV1.tsx` — brand text, Days in A/R caption, hide $0 write-off
- `src/lib/report-to-rcm.ts` — brand text, caption, E/M row status, remove duplicate section, hide $0 write-off
- `src/components/report/Coding.tsx` — "no benchmark" wording
- `src/routes/app.claims-recovery.tsx` — tab title
- `src/lib/overview-v1.ts` — only if the saved Days in A/R block gains a field
- Tests: `tests/overview-v1.test.tsx`, a `report-to-rcm` test for the E/M row and the single criteria table, plus the SQL test below
- `docs/PROJECT_RECORD.md` — record the decisions

## Migration 0193 (not applied by me)

Delivered the same way as 0192: one transaction for you to run in the SQL editor, with the journal row, body kept at `docs/0193_…sql`.

- Replaces `_overview_v1_compute` with the two snapshot lookups changed and Days in A/R taken from the run's saved A/R result. Guarded by a checksum of the current function so it stops if the live version differs. Same owner, `search_path` and revoked grants as today.
- If approved: replaces `engine_em_distribution` with the Family medicine name match only.
- No table, policy, flag or setting changes. 0192 must be applied first, or I renumber.
- Tested on a throwaway local PostgreSQL before hand-over: aging dated after period end is found; write-off is $0 when A/R exceeds the gap; unchanged result when the aging is dated inside the period.

## Verification

Full Vitest, Bun and Python suites and the production build, with counts reported. The screen and PDF are checked with a synthetic saved report in the browser; the real fix is confirmed only when you run a new Cedar Grove audit after 0193.

## Also noticed, not in scope

- The exclusion check was skipped on this run with "OIG LEIE list not loaded yet", so that row reads "Not enough data".
- The Specialty rules check was skipped: no rules pack exists for Family medicine.
