# PDF and Turnstile small fixes

## Scope
Code and presentation only. No database tables, migrations, audit-engine/scoring changes, amount changes, reloads or publication. Real uploads confirmed OFF. Wait for Fiza's go before implementation.

## Changes
1. Apply the existing Verdict cell protection to the table header too, reserving enough width for Verdict, Issues, Watch and OK.
2. Correct count-sensitive report wording, including “on 1 encounter”, in the report presentation layer only. Keep stored finding text and engine SQL unchanged.
3. Appendix B: sort existing underpayment rows by descending variance and show only the top 25. Add “Top 25 by variance. The full list is available in the underpayment CSV download.” Preserve the full CSV and all totals; do not limit the underlying data.
4. Keep “GRADE D” together and allow a deliberate break before the grade if needed, so D never occupies a line alone. Preserve the existing score and grade.
5. Change the shared Turnstile widget retry option from never to auto; retain token clearing, stale-callback protection and existing retry/remount handling.
6. Appeals stays read-only: explain deadline handling and inclusion in the screen estimate versus the report's frozen, audit-time estimate. Do not hide buttons or change amounts in this task.

## Files
- src/components/report-rcm/Report.tsx
- src/components/report-rcm/report.css
- src/lib/report-to-rcm.ts
- src/components/Turnstile.tsx
- Focused tests beside the existing report and Turnstile tests; roadmap.md

## Tests and verification
- Synthetic 755-row Appendix B input: exactly 25 selected, descending variance, source array unchanged; CSV path remains full.
- Synthetic report count cases: 0, 1 and 2; dollar values and grade unchanged.
- Intercepted Turnstile render: retry auto and existing token/reset/error behavior retained; no real challenge or auth-setting change.
- Render synthetic PDF and inspect Verdict, single encounter wording, Appendix B and grade; compare page count and verify no blank pages. Inspect screen at 390/1024/1440.
- Run focused tests and correctly separated Vitest/Bun suites. Report current migration-mirror blockers separately rather than silently repairing unrelated files.

## Read-only Appeals finding
Live installed appeal_workbench retains rows with an existing appeal even after the deadline; its estimate does not exclude those expired rows. The screen sums open rows without deadline filtering, and Generate letter checks status/category only. appeal_start also has no deadline check.

Nov12 read-only Summit aggregate: open expected payments 3,904.54, including one expired open row with expected payment 57.00. At the standard 50% rate this matches the shown 1,952.27 and includes 28.50 from that expired row.

The Nov6 Summit report stores recoverable_usd 2,071.47. The installed engine excludes deadlines already expired when the audit runs, not deadlines that expire later; the report remains a historical snapshot. No report or amount was changed. Per-line linkage to the report's saved recoverable evidence has not yet been verified.