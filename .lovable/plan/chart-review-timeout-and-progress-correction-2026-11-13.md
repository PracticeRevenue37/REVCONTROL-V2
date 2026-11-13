# Chart-review timeout and progress correction

## Changes
1. **One visit per worker step.** Remove the loop that claims further visits in the same roughly 40-second step. Preserve the existing database claim lock, AI preflight/backoff, direct Anthropic model, de-identification, structured output and coder QA gates.
2. **Bounded timeout with three visit attempts.** Keep the step's deadline and reserve time for saving results. Cap the chart AI request at 30 seconds, or the remaining step time minus a saving allowance if shorter. Use existing `ai_reviews` records to count timed-out visit attempts: after attempts one and two, save the fixed `TIMEOUT` result, release the claim and leave the visit pending for a later worker tick; after attempt three, use the existing “AI unavailable” fallback. Timeout retries happen in later ticks, not three long calls squeezed into one step. Preserve unrelated report-summary transport behavior and existing non-timeout error handling. If attempt history cannot be read or written, do not treat the visit as successfully completed.
3. **Sample-page progress.** Reuse the shared documentation-progress calculation and show successful reviewed, failed and pending counts distinctly. Retain timed refreshing while work is active, add a refresh action and refresh on returning to the page; ensure the finished state displays final counts too. Test the existing four-second refresh and fix any demonstrated update failure rather than replacing shared loading logic indiscriminately.

## Existing request: read-only finding
Request `2e95da86` is now `qa_pending`: **14 visits AI-done, 6 AI-failed**, all six failures recorded as `TIMEOUT`. Existing claiming selects pending visits on running requests only. These failures are final for automatic scheduling and will **not retry themselves**. This change will not reset the request, retry those visits, make AI calls or advance QA/publication. Any later retry requires separate explicit authorization.

## Scope
Files: `src/backend/fns/chart-review.server.ts`, chart-specific transport handling if needed, `src/pages/portal/Tier2Sample.tsx`, shared progress helper only if required, their existing tests, and project rules/task record.

No tables, migrations, database changes, RLS changes, new secrets, model changes, ledger actions, audit SQL/math changes or publication. Preserve all existing security checks.

## Verification
- Synthetic tests: one claim/review per tick; deadline/AI timeout leaves saving time; first and second timeouts remain pending; third becomes unavailable; successful retry finishes; history/save failures do not finalize; existing preflight/off-switch behavior remains correct.
- Synthetic sample-page check: changed responses update counts automatically and through refresh, including transition to coder QA, at 390/1024/1440 widths. Do not press coder QA actions or call the live AI provider.
- Run focused and full regression tests and inspect compilation diagnostics.

## Risks
Timed-out provider calls may have been billed even without a usable reply; up to three attempts can incur additional charges after publication. Database schema is unchanged; existing stored invalid-review records supply the retry history. The earlier 0/20 display's precise cause is not yet proven; browser verification will exercise the actual refresh path.