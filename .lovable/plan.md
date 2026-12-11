# Why the Cedar Grove TEST report shows the old layout, and how to switch new runs to the new report

Nothing was changed. All findings below come from read-only checks made now against the repo and the connected database.

## 1. What decides whether the new Overview is built and saved

The new Overview is not a screen setting. It is a block of saved figures (`overview_v1`) written into the report at the moment the report row is first created. The screen only shows it when that block exists; otherwise it shows "Overview not saved with this report".

The block is written by the database trigger `report_input_snapshot_0187` on `public.reports` (migration 0189), and only when all three are true:

1. The practice is marked Test (`organizations.is_test = true`).
2. The run has no earlier report. If one exists, the new version copies the earlier version's saved blocks and stops, so it never gains an Overview the first version lacked.
3. The `report_overview_v1` feature flag is enabled AND (the practice id is in the flag's allow list OR rollout is 100).

A second trigger (`report_overview_claims_0189`) then freezes the claim lists behind each Overview figure, and the drill-down pages apply the same Test + flag check.

Not involved: `engine_settings` (no report or overview key exists), report version numbers, plan or tier settings, and app code. The app has no switch of its own.

## 2. Current values in the connected database

| Check | Value |
|---|---|
| Cedar Grove Family Medicine (TEST), id `acc89913-e7ce-4a86-9874-594014059057` | `is_test = true` (passes) |
| `report_overview_v1` flag | enabled = true, rollout = 0, allow list = empty (FAILS) |
| Live trigger contains the flag check | yes, and it is enabled on `reports` |
| The report (run `6d926cb9-…`, version 1, tier 1, published) | `overview_v1` not saved, 0 frozen drill-down rows |
| `uploads.accept_real` | false (unchanged) |

Cause: migration 0189 filled the allow list with "every Test practice that exists right now". On the clean database no practices existed when the settings were copied, so the list is empty and no practice qualifies.

All 15 `feature_flags` rows:

| Flag | Enabled | Rollout % | Allow list |
|---|---|---|---|
| adjustments_log | true | 0 | empty |
| ai_connection_test | true | 100 | empty |
| billing | false | 0 | empty |
| call_requests | true | 0 | empty |
| changes_0186 | true | 0 | empty |
| chart_review_ai | true | 100 | empty |
| feedback | true | 100 | empty |
| free_report_trim | true | 100 | empty |
| quick_wins | false | 0 | empty |
| release_notes | true | 100 | empty |
| report_history | true | 100 | empty |
| report_overview_v1 | true | 0 | empty |
| status_page | false | 0 | empty |
| summit_demo | true | 0 | empty |
| supplemental_audit | true | 0 | empty |

Note: `adjustments_log`, `changes_0186`, `supplemental_audit`, `summit_demo` and `call_requests` have the same shape (on, 0%, empty list). If any of them were limited to Test practices on the old database, they are currently off for Cedar Grove too. I did not trace how each one is evaluated; this plan does not touch them.

## 3. The exact change

There is no admin toggle: the Product operations screen lists a fixed set of flags and `report_overview_v1` is not one of them. The change is this SQL, for you to run in the Supabase SQL editor. I will not run it.

```sql
BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.organizations
    WHERE id = 'acc89913-e7ce-4a86-9874-594014059057' AND is_test = true
  ) THEN
    RAISE EXCEPTION 'STOP: Cedar Grove is missing or not marked Test';
  END IF;
END $$;

UPDATE public.feature_flags
SET organization_allow_list = ARRAY['acc89913-e7ce-4a86-9874-594014059057']::uuid[],
    updated_at = clock_timestamp()
WHERE flag = 'report_overview_v1'
  AND enabled = true
  AND rollout_percent = 0;

INSERT INTO public.audit_log (actor_id, org_id, action, entity)
VALUES (NULL, NULL, 'feature_flag_manual:report_overview_v1:allow_cedar_grove_test', 'feature_flags');

SELECT flag, enabled, rollout_percent, organization_allow_list
FROM public.feature_flags WHERE flag = 'report_overview_v1';

COMMIT;
```

Expected result row: `report_overview_v1 | true | 0 | {acc89913-e7ce-4a86-9874-594014059057}`. Safe to run twice (same end state, one extra audit line). Rollout stays 0, so real practices stay off; even at 100 the trigger still requires a Test practice.

To undo: set `organization_allow_list = '{}'` on the same row.

Each future Test practice needs its id added to this list the same way (or rollout set to 100, which covers every Test practice and no real one).

## 4. Does the existing report need a re-run?

Yes, and it must be a brand-new audit, not a re-run of the same one.

- The existing report keeps the old layout permanently. Saved reports are never rewritten.
- "Re-run this engine" in admin and re-publishing both stay on run `6d926cb9-…`. Any new version of that run copies version 1's saved blocks, which have no Overview. It will show the same message.
- After the SQL above, start a new audit for Cedar Grove from the practice side. Its first report will have the Overview saved and will open on the Overview tab.

## Technical details

- Trigger source: `drizzle/migrations/0189_overview_v1_snapshot_and_metric_claims.sql` lines 840–953 (flag check at 941–951, previous-version copy at 861–869); 0190 only fixed a type cast in `_overview_v1_compute`.
- Screen: `src/components/report/ReportView.tsx` lines 82 and 145–156 read `payload.overview_v1` only.
- Admin flag list: `PRODUCT_FLAGS` in `src/lib/product-operations.ts`.
- The audit-log line follows the form migration 0189 used for its own flag change.

## Not checked

- The SQL is untested; I ran nothing that writes.
- Whether the practice can upload the same synthetic 837/835 files again for a second audit, or whether duplicate-file checks will ask for different files.
- The new Overview has not been seen rendering on this database; that needs the new run.
- How the five other "on, 0%, empty list" flags behave for Cedar Grove.
