# AI health, flag safety and synthetic prompt comparison

## Verified findings
- Real uploads are OFF. Fiza's account completed `admin_ai_connection_test:OK` on **10 Nov 09:38:22 UTC**. Both health readers currently exclude connection-test outcomes, so old chart/summary failures remain the displayed evidence.
- Status page, billing and Quick Wins are **OFF**, with rollouts **98%, 100%, 100%** respectively. AI connection test is ON. Existing `free_report_trim` is ON; `summit_demo` is ON at 0%. No flag was changed during investigation.
- Today's flag-save records all identify Fiza's account, at **09:23:19, 09:23:45, 09:27:49, 09:30:18, 09:33:40, 09:34:08, 09:34:26, 09:36:37, 09:36:50 and 09:37:02 UTC**. They store neither flag name nor before/after values. Exact per-flag attribution cannot be reconstructed; an account record does not establish who personally clicked.
- The existing save function updates only `p_flag`, not all flags. The page also sends one row per save. Missing status-page rows default to ON/100% in the form: a misleading default, but not proof that other rows were saved automatically.
- Chart v1 is active and v3 inactive; **both currently use `claude-sonnet-4-5`**. Comparing them is a prompt comparison, not a Sonnet 5.5 migration.

## Changes after plan approval
1. **AI health:** include completed admin connection-test results in both health readers. A newer successful check supersedes older connection failures; newer failed work supersedes the successful check. Preserve historical failures and distinguish connection success from chart-quality certification. Do not republish a report.
2. **Flag form:** reproduce cross-row saving with synthetic browser data; fix any demonstrated cause. Make missing flags fail OFF, preserve unrelated rows/drafts, and test saving one flag never changes another. No theme changes.
3. **Synthetic regression:** extend the existing offline comparison tool to read exact v1/v3 prompt snapshots, use only fixed fictional notes, run serially with bounded timeouts, and report per-class TP/FP/FN, precision/recall, input/output tokens, verified-price token cost and p95 latency. No staging/production test writes, promotion or invented certification row. If verified pricing is unavailable, report tokens and explicitly unavailable dollar cost. Retain the 90% E/M and 95% procedure gates; report failures and stop rather than adjusting expected answers.
4. **Retirement evidence:** record official dates and their meaning in the review/settings proposal. `claude-sonnet-4-5-20250929` retires **30 November 2026**; `claude-sonnet-5-5` remains active, with retirement **not sooner than 28 September 2027**, not an announced exact retirement date. Preserve the distinction so an earliest retirement bound does not become a false hard deadline. Source: https://platform.claude.com/docs/en/about-claude/model-deprecations . Do not silently change either prompt model.
5. Update the project record with results, audit evidence, changed files, test counts and remaining approvals.

## Settings and SQL — separate approval boundary
- Reset only status page, billing and Quick Wins to OFF/0 using the existing fresh-authenticator, audited admin control; preserve AI connection test. Never bypass step-up with direct privileged updates. This requires an authorized admin session; otherwise provide exact controls for Fiza.
- No new table is proposed for health/form work. For future per-flag attribution, prepare full SQL plus rollback for `admin_save_feature_flag` to append the flag identity and bounded before/after configuration to the existing hash-chained log, without patient data or changing existing RLS.
- Retirement configuration/schema changes remain proposals. Show the complete SQL and rollback, request a fresh backup timestamp, and wait for separate **SQL go** before any database change. Do not apply the older combined LEIE package as part of this task.
- Do not turn other flags on or alter unrelated settings. Existing enabled flags outside the three named flags are disclosed above; any further OFF reset must be explicit and must not accidentally disable free-report safety.

## Canonical recovery: what needs approval
The flag currently has **no wired canonical ledger implementation**. Turning it on will not fix duplicate recovery rows and must not authorize republish.

Approve the **complete reviewed financial package**, not the switch alone: canonical practice/claim/line/finding identity; retained per-run observations; immutable payment evidence; idempotent sync and all summary/export consumers; a lossless duplicate mapping with Identified before/after, unresolved amounts and latest report total; exact rollback; disposable golden/RLS/payment/replay acceptance. Historical A/R/NCCI member identity and overwritten payment history must be proven or fail closed. After those prerequisites, fresh backup and exact SQL go authorize application; flag enablement is a later separate decision. Finished report totals and engine math remain locked.

## Tests and limits
- Focused tests: newer successful/failed AI check precedence; connection-vs-quality distinction; one-row flag saves/default-OFF; precision/recall including zero denominators, p95 and token accounting; existing promotion/refusal tests.
- Run the full safe local suite and lint after implementation; stop on changed test results. Browser-check flag controls with synthetic interception; authentic settings changes need fresh authenticator proof.
- No engine SQL, audit math, existing RLS, theme changes, report republish, recovery mutations, version promotion or publication.
- Not yet run: synthetic provider comparison, new tests, authenticated flag reset or SQL. Docker/staging acceptance remains unavailable; no hosted fallback.