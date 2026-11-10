# Payment-proven Recovery ledger

## Scope

Reuse the existing Recovery ledger, payment matching, dashboard, Recovery page, ROI PDF/CSV and admin aggregates. Fiza confirmed **recoverable findings only**: prevention and unrecoverable timely-filing items remain outside recovery opportunity totals. No second ledger or redesign.

Real uploads are OFF (read-only check). Keep all new switches OFF; no publishing. Preserve engine SQL, all 13 checks, audit math, existing RLS, stored reports and Summit golden inputs (130 lines/$861.02). Recovery-accounting changes below require explicit SQL approval, not an engine change.

## Existing pieces and remaining gaps

- `recovery_ledger` / `recovery_events`: statuses, owner, notes and published-report linkage exist.
- Later 835 matching already stores payment/check/date evidence, but currently overwrites the previous payment evidence and uses a configurable 95% completion threshold. Manual recovered amounts remain possible in Recovery even though the appeal workflow no longer accepts them.
- Monthly/category summaries, recovery percentage, average days, PDF/CSV and admin aggregates exist. Current PDF wording includes manual entries, so those totals cannot be called exclusively payment-proven.
- Existing unit tests cover statuses and limits, not the actual five-line ingestion acceptance.

## 1. Evidence and matching

- Reuse `recovery_ledger`, `recovery_events`, `remits`, `files` and existing appeal linkage. Add an immutable payment-evidence table only if the existing event schema cannot safely retain unique payment references, adjustments and replay protection.
- Require same-practice, exact claim-line linkage, later payment date and a validated 835 source. Distinguish additional insurer cash from original payment and patient cost-sharing; never infer payment from an appeal decision or a manually entered amount.
- Retain all check/EFT references, payment dates and source evidence. Deduplicate reuploads and repeated trigger updates; do not sum repeated/cumulative snapshots as separate cash payments. Ambiguous evidence stays open with a plain review reason.
- Partial payments remain **In progress** until verified cash meets the supported line target; preserve appeal won-amount evidence. Do not silently keep the old 95% shortcut under the new proof mode. Show the exact proposed completion rule in SQL for approval before changing it.
- Handle multiple payments and reversal/adjustment evidence without overwriting prior proof or counting the same payment twice. Preserve historical/manual entries but exclude unverified manual amounts from new payment-proven totals; no backfill from guessed data.
- Prevent manual amount entry or manual “Recovered” from manufacturing payment proof. Continue allowing owner/notes and In progress / Written off / Not pursued workflow changes, with existing recovery limits and hash-chained activity logs.
- Reuse queued ingestion; no synchronous bulk reconciliation, automatic audit start or report publishing. New behavior is behind a default-OFF Product switch and existing Recovery Plans & limits entitlement. Existing automatic background history must not be lost on downgrade.

## 2. Screens and exports — additive only

- Reuse `src/components/recovery/RecoveryLedger.tsx`, existing dashboard recovery card and `src/routes/app.recovery.tsx` / `admin.recovery.tsx`.
- Present identified estimates, verified cash, remaining open work, recovery percentage and average days consistently by month/category. Explicitly distinguish partially paid cash from fully recovered line counts. Preserve existing report figures; do not annualize recovered cash.
- Existing branded ROI PDF uses aggregate figures only; update evidence wording and data source, not appearance. CSV uses masked claim references and safe evidence fields, excluding patient names and unsafe free-text notes/titles. Reuse authenticated, logged export checks.
- Admin case-study totals remain aggregate-only and cannot mix synthetic TEST cash with real-client results. No practice/claim/patient evidence is sent to emails, AI, analytics or Zoho.
- No theme/global CSS/shared-component edits; preserve existing colors, fonts, spacing and layouts. Check 390/1024/1440 and light/dark/system.

## 3. Database approval gate

After plan approval, prepare a **complete numbered proposed migration** and touched-object list. Expected scope: additive evidence storage if needed, recovery-only matching/status/read/aggregate functions and default-OFF switch configuration. No existing RLS or engine function edits.

Show the full SQL, request a fresh backup confirmation for this change, then wait for separate “go” before applying anything. No migration or test against the shared backend substitutes for isolated verification. If the solution needs a locked-object change, stop and explain first.

## 4. Tests and acceptance

- Write concrete expected answers first, using generator-produced synthetic data in a separate disposable TEST practice—not Summit.
- Select five eligible denied lines with known target amounts and baseline dates. Produce a real follow-up 835 paying exactly those five; ingest through the existing parser and queue. Assert all five ledger IDs become Recovered with exact verified amounts, check/EFT reference and dates; every unrelated line remains unchanged.
- Additional cases: partial payment stays In progress; additional partials accumulate only distinct evidenced cash; replay changes nothing; foreign-practice/same-claim-number collision cannot match; old dates, ambiguous linkage and missing evidence cannot recover; reversal does not leave overstated cash; manual status cannot invent proof.
- Assert summary/month/category totals, percentage, average days and PDF/CSV parity; verify Free/direct-request denial, owner/admin authorization and aggregate privacy. Extend SQL isolation coverage for every added table/RPC without altering existing policies.
- Run full unit/parser/report suites, disposable golden engine checks and RLS matrix. List pass/fail/skipped per suite and changed files/migrations. Synthetic UI checks do not count as real signed-in payment acceptance.

## Not done until verified

The five-line staging ingestion, database isolation and golden checks require a verified isolated staging/CI target and authenticated synthetic practice. Those prerequisites are currently unverified; never use the shared Summit backend or claim acceptance from unit mocks. Staging activation needs explicit authorization; Main switches stay OFF. No billing, fees, AI, published-report recalculation or unrelated connector work is included.
