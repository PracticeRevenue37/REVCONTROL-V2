# Payment-proven Recovery — acceptance preparation

Approved plan: payment-proven-recovery-ledger, 9 November 2026. Recoverable-only scope confirmed by Fiza. No changes to engine SQL/math, all 13 checks, existing RLS, report totals, Summit fixtures or appearance. No feature switches enabled; no publishing.

## Implemented in this step

- `tools/generate_recovery_followup.py`: derives a synthetic-only follow-up 835 and expected.json from unchanged `tools/generate_synthetic_data.py` output. No network/database access; exact selected baseline denial rows are validated before generation.
- `tests/recovery-followup-parser.test.ts`: validates normal upload content inspection, five exact parser rows/amounts, payment date, EFT trace and zero patient responsibility; generated temporary files are removed.
- `docs/PROJECT_RECORD.md`, `roadmap.md`, this document and archived approved plan.

## Exact fixture parser results

| Synthetic claim / line |        Paid | Payment date | Check/EFT trace      |
| ---------------------- | ----------: | ------------ | -------------------- |
| CLM500014 / 1          |     $242.00 | 2026-10-15   | SYNTHETIC-RECOVERY-5 |
| CLM500024 / 2          |      $74.80 | 2026-10-15   | SYNTHETIC-RECOVERY-5 |
| CLM500032 / 1          |     $140.80 | 2026-10-15   | SYNTHETIC-RECOVERY-5 |
| CLM500033 / 2          |     $115.50 | 2026-10-15   | SYNTHETIC-RECOVERY-5 |
| CLM500082 / 1          |      $74.80 | 2026-10-15   | SYNTHETIC-RECOVERY-5 |
| **Total: 5**           | **$647.90** |              |                      |

These are fixture payments, not measured client recoveries. Baseline denied paid amounts are zero. Target amounts are test-only expected targets; actual ledger target/eligible-finding assertions require the isolated database scenario. No report fixture has been created or published.

## Current results

- Focused fixture parser: 1 passed.
- Full suites: 599 Vitest + 6 Bun + 6 Python + 6 standalone bridge Node = **617 passed, 9 skipped, 0 failed**.
- Skipped: five Bun golden DB cases and four Vitest database cases. No SQL/RLS/golden execution or signed-in acceptance pass claimed.

## Current blockers, not acceptance

The shared parser uses a Map keyed by claim-line ID and remits upserts on claim_line_id, so multiple transaction payments in one file can be collapsed before the database trigger observes them. A trigger-only evidence ledger cannot repair discarded transactions. Separate evidence ingestion must retain per-transaction facts without changing the canonical engine-input selection; this needs explicit proposed SQL/code review and disposable verification.

Legacy Recovery still allows manual amount/status entry, overwrites individual payment evidence, and uses a 95% threshold; its summary and PDF are not exclusively payment-proven. These have not been changed ahead of database approval. Historical manual amounts must not be silently certified or guessed into the evidence ledger.

An isolated staging/CI backend and authenticated synthetic practice are not available/verified. No migration is proposed as safely executable yet, none applied, and no credentials are needed for local fixture generation. Financial/access migrations must not be applied to the shared backend as a substitute for disposable testing.

Next gated step: provide/verify an isolated staging pair and CI runner, then prepare complete additive evidence SQL with explicit completion/partial/replay/reversal rules and touched-object list, obtain fresh backup confirmation and separate go, and test five-line ingestion with readback and scoped cleanup. Do not use Summit. Retain existing UI until the supporting read paths are verified.
