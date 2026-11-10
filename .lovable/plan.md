# Tier 2 regression continuation

## Verified starting point
- Real uploads are OFF. No publication, activation, report release or switch changes.
- The durable sealed checkpoint already contains **v1: 204/204**, zero failed outputs and one repair. Reuse it rather than repeat paid calls. Its model is `claude-sonnet-4-5`; saved estimated token cost is $4.285179 and p95 is 23.29 seconds.
- Existing inactive chart v2 uses `claude-sonnet-5-5`, with prompt text identical to v1; its separate checkpoint has 25/204 cases. Chart v4 does not exist. Summary v2 is active and uses `claude-sonnet-5-5`.
- `summary_prompt_tests` is absent. Do not claim a recorded test or bypass authorized admin creation.
- HTTP 400 is a rejected request, not proof of successful inference; require successful validated outputs before certification.

## Changes after approval
1. Extend the existing offline runner, not the audit engines or public screens. Resume from sealed per-case checkpoints in bounded chunks of at most 30, with a time budget that stops before starting another call near the execution limit. Use a single-flight lock and no automatic repeat of an interrupted/unknown call.
2. Persist an attempt entry **before** each provider call and usage immediately when returned, including repairs. Record chunk totals and interrupted attempts. Unknown billed cost stays explicitly unknown, never zero; token estimates are not invoices. Preserve fixture, prompt, request-contract and ordering identities; changing candidate IDs must not relabel existing v2 outputs as v4.
3. Save v4 **inactive** via the existing admin creation action with fresh authenticator verification and audit logging. Use unchanged v1 prompt text and `claude-sonnet-5-5`. If the server guard or verified admin session blocks creation, stop that action and report the blocker; do not insert directly or weaken verification. Any necessary SQL is shown with rollback for separate SQL approval.
4. Run all 204 synthetic cases for the newly saved v4 sequentially after checking v1 completion. Stop for provider denial/credit failures; report partial evidence honestly. Work runs only during active execution: unfinished chunks are resumable, not promised background work after the turn ends.
5. Report exact E/M and procedure denominators, accuracy against **90% / 95%**, per-type precision/recall, invalid outputs, total known/unknown cost and p95. Verify whether the 204-case fixture supports exact procedure-code/unit accuracy; modifier-25 detection must not substitute for procedure accuracy. Keep the separate 20-note acceptance results labelled separately.
6. Examine ten saved synthetic overcoding false positives against expected labels and model rationale. Separate modifier-25 eligibility being double-counted as E/M overcoding from genuine MDM disagreement; do not change expected answers to improve scores. Recommend activation only on complete valid gate evidence, without activating anything. Target deadline: **20 November 2026**.
7. Run the existing summary-v2 test using synthetic numeric-only report input. Preserve the result locally. Prepare the smallest standalone `summary_prompt_tests` schema/trusted recording SQL with rollback and role tests for separate SQL approval; do not apply the other held QA SQL. Record through the trusted server path only after that approval.

## Scope and tests
- Likely files: `tools/tier2_model_compare.ts`, its existing batch/metric helpers and focused tests; durable result/report documents and project task record. No theme, audit SQL/math, existing RLS or golden changes.
- Tables involved: read `prompt_versions`; authorized creation adds one inactive row plus the existing audit log. Summary recording needs an approved new `summary_prompt_tests` table; schema changes require the standing backup/SQL-go process.
- Add focused tests for at-most-30 chunks, resume identity, single-flight exclusion, interrupted usage/unknown-cost accounting, no ambiguous replay, failed-output denominators and exact 90%/95% thresholds. Run focused tests, then available full suites and changed-file lint.
- Database/staging acceptance remains blocked without an approved isolated environment. No new version is recommended solely from incomplete or non-equivalent evidence.