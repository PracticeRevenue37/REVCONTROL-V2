# Summit verification and frozen-appearance report fixes

## Boundaries

No audit engine SQL, 13 checks, audit math, existing RLS, golden fixtures, new switch activation or publishing. No new tables, policies or migrations. Preserve themes, global CSS, shared UI components and all existing visual values; restore only the specifically requested appeal-status grid.

## 1. Database-test safety decision

Do **not** retarget the existing disposable tests to Summit:

- `tools/ci_golden_engine.ts` creates Auth users, opens uploads globally, uploads Storage objects, parses files and starts audits through separate requests. An outer SQL rollback cannot undo these operations.
- `tests/sql/role_isolation_matrix.sql` is explicitly disposable-only, creates identities and sessions, temporarily changes shared settings and probes broad tables/RPCs.
- `supabase-source/tests/rls_test.sql` creates separate synthetic identities and fixtures; it is not an existing-Summit test.
- November 4 documentation describes disposable reference-fixture rollback tests. The older Summit engine-equivalence script temporarily alters function search paths and therefore violates the current prohibition on engine SQL changes.

Report these files as **NOT RUN — unsafe on the shared backend**, not failed or passed. Retain the existing disposable CI route for actual execution. A separate Summit read-only assertion comparison may validate stored results, but is not a replacement for running engines or the RLS matrix.

## 2. Resolve current run visibility and compare results

Available managed reads currently show the latest Summit audit dated November 6 (`0f97dcc0`), no November 9 run, and no rows for the three new flags. Do not assume those reads represent the user's newly started audit. Request the new audit page link/run ID and resolve access/environment before any run-specific writes.

The historical $22,403.40 report was located: run `a23b2346`, final version 7, published November 4 at **12:16:06 UTC**; this differs from the supplied “16:14” time. Preserve that discrepancy in the report.

Once the correct new run is visible and complete:

- Read only numeric/non-PHI aggregates, engine/job statuses and publication/hold fields.
- Produce a full table for every numeric expectation in `docs/golden_expected.json`, with expected, observed, pass/fail or unavailable; compare matching stored metrics against the November 4 report.
- Explain publication versus hold using actual stored reason and unchanged publication rules. Never initiate or force publication.

## 3. One AI-summary verification

The replacement key is saved but not verified. Use the existing authorized summary path only if it can generate one summary without publishing, altering totals or activating switches. Keep its aggregate-only input and number validation. If the current path republishes or the correct run/session is unavailable, stop that part and explain; do not call publish as a shortcut. Read actual AI health and distinguish Claude output from template fallback. No new model migration or key disclosure.

## 4. Finish text-only report items and restoration

- `src/components/report/Summary.tsx`: label Quick Wins dollar figures **Estimate**; avoid non-null assertions in touched code.
- `src/components/report/Denials.tsx`, `Recovery.tsx`, related report findings/KPI/summary views and `src/lib/report-to-rcm.ts`: identify win-rate-derived dollars and add explicit **Estimate** copy in existing labels/text, never change numeric values or payment-proven recovered amounts.
- `src/components/report/TeamGaps.tsx` and shared printable team copy: add exactly “Owner totals include unrecoverable items; opportunity total excludes them.”
- `src/components/report/Scorecard.tsx` and printable scorecard copy: clarify Today / 90-day / six-month target text without changing classes, positioning or spacing. Reproduce 49 / 74 / 85+; if actual overlap cannot be resolved by text-only formatting, report the restriction rather than silently redesign.
- `src/pages/admin/EngineSettings.tsx`: visible existing subtitle/confirmation copy: “Global — applies to all practices' future estimates. Confirm before approving.” Document in `docs/PROJECT_RECORD.md` that per-org application requires a locked engine change.
- `src/components/appeals/AppealsWorkbench.tsx`: restore only the status-entry grid from two to its previous three columns; label learned-rate amounts as estimates.
- Close the fixture-definition question: 6 cross-claim duplicate lines; 8 separate same-claim biopsy issues. Do not change fixtures or accounts.

## 5. Verification and full change inventory

- Run the full existing Vitest/Bun suite and list pass/fail/skip counts; keep DB tests separately marked NOT RUN.
- Verify web and actual printable PDF using synthetic report inputs at 390/1024/1440 in existing themes, where feasible. Manual authenticated remit checks remain separate.
- Audit the **whole Recovery Autopilot/Quick Wins feature diff**, baseline `a858dc7` through final HEAD/worktree, not only this turn. List every file and migration, and verify zero theme/global CSS/shared UI diffs. Separately disclose the authorized appeal-grid restoration and any existing non-additive visual changes.
- Update `roadmap.md` and `docs/PROJECT_RECORD.md` with truthful results, unresolved target/run access, AI checks and test safety limitations.

## Inputs still needed

New Summit audit page link/run ID. Disposable CI access/results remain necessary for the unmodified golden ingestion and isolation suites. No new SQL or secrets requested.
