# Live chart review: patient_status from the billed E/M family

## Correction to my last message
The live review already sends `facts.patient_status` (PRD 9.4) — it is built in the database function `review_context`. I missed it because I searched only the app code. The rule there differs from yours in one case:
- billed 9920x -> "new" (same)
- billed 9921x -> "established" (same)
- **no E/M billed -> "established"** (should be "unknown")
- both 9920x and 9921x on one claim -> "new" (same as the test runner: new wins)

## Change (code only, no migration)
1. New `src/lib/patient-status.ts`: one function `patientStatus(billedLines)` -> "new" | "established" | "unknown". It checks 99202–99205 first, then 99211–99215, otherwise "unknown".
2. `src/backend/fns/chart-review.server.ts` (`reviewEncounter`): after `review_context` returns, overwrite `ctx.facts.patient_status` with `patientStatus(ctx.billed_lines)` before `buildUserMessage`. Nothing else in the request changes.
3. `tools/tier2-exact-compare.ts`: use the same function, so test and live share one rule. The runner currently sends no status at all when there's no E/M, so it will now send "unknown" instead.
4. `review_context` is left unchanged, so no migration is needed. The app value replaces the database value on every call. Because 9920x/9921x results match, only no-E/M encounters change.

## Tests (synthetic only)
- `tests/patient-status.test.ts`: 99203 -> new; 99214 -> established; only 11102/17003 -> unknown; 99204 + 99213 -> new; empty or missing lines -> unknown; 99201 and 99210 (not in the code ranges) -> unknown.
- Add one case to the existing `tests/tier2-review-queue.test.ts` (mocked database and AI). It calls `reviewEncounter` with a mocked `review_context` that returns `patient_status: "established"` and procedure-only billed lines, captures the request sent to the AI, and checks it contains `"patient_status":"unknown"`. A second variant checks 99213 -> "established". The mocked AI must be called exactly once, and no real call is made.
- Full suite plus the Bun tests, including the Summit golden check.

## Confirming the live path without a real audit
- The mocked-call test above runs the real `reviewEncounter` code end to end up to the outgoing request. That is the live code path, so it proves what gets sent.
- Read-only check: run `review_context` against existing synthetic Summit TEST encounters and list how many are procedure-only, i.e. how many would switch from "established" to "unknown". Counts only, no note text.
- No audit, no Claude call, no queue job.

## Not changed
- Audit SQL, engine math, the 13 checks, RLS and `review_context`. No migration.
- Prompt versions: v4 stays inactive and v1 stays active. Nothing is published.
- The saved v4 regression results stay valid. The runner already sent new/established for every E/M case, and the 69 no-E/M cases will now get "unknown" in future runs. Re-running them is optional and needs separate approval.

## Activation order after approval
Build -> tests -> publish (you) -> activate v4 (you, in Admin -> Prompt versions).
