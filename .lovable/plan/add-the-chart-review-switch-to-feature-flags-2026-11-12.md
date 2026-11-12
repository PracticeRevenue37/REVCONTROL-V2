# Add the chart-review switch to Feature flags

- Add `chart_review_ai` to the existing Product operations → Feature flags list.
- With no saved row, show it enabled with 100% rollout and an empty organization allow-list; preserve saved values when a row exists.
- Reuse the existing editor and `admin_save_feature_flag_reviewed` save flow unchanged, including identity verification and reason.
- Update default-safety tests to allow only this explicit ON exception; retain OFF defaults for all other missing flags.
- Verify synthetic ON/OFF save requests and missing/saved-row display without database writes; run related tests and check preview compilation.

## Scope
Code: `src/lib/product-operations.ts`, existing flag tests; reuse `src/pages/admin/ProductOperations.tsx` without unnecessary changes. No tables, policies, SQL, feature-state changes, emails or publication. Record this small change in the task roadmap.

## Read-only results
Real uploads are OFF. Their menu path is Menu → Settings → Security policies → Accept real uploads.
Current screen ON flags: report_history, release_notes, feedback, ai_connection_test (all 100%, empty allow-lists). Other listed flags are OFF, with missing rows using OFF/0% defaults. `chart_review_ai` has no saved row.

Await go before code edits. Genuine flag saving remains unverified because this task forbids database changes.