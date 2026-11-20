# Approved Admin alerts v2 installation

20 November 2026. Backup confirmed by Fiza: **15:34:51 UTC**. Upload switch independently checked OFF before and after. Approved hourly-event/daily-standing limits retained by Fiza's 16:41 answer.

## Applied and read back

Applied once: `drizzle/migrations/0168_admin_alerts_v2.sql`; byte-identical mirror `supabase-source/migrations/0168_admin_alerts_v2.sql`. SQL is the approved v2 semantics with transaction wrapper removed for the migration tool and formatting compacted. No engine, dollar calculation, existing RLS, recipient list or schedule changed. The installation initializes the cutoff and appends one fixed `admin_alerts_v2_installed` hash-chain event. It does not call the mail publisher or worker.

Readback confirms three nullable queue timestamps, five triggers, one install cutoff, the v2 Admin feed definition, and service-only access to all seven new functions. Each has EXECUTE only for owner/service role; PUBLIC, anon, authenticated and sandbox_exec have none. `admin_alerts()` retains its existing Admin check/grants.

## Legacy feed preservation

`admin_alerts_for_job()` remains byte-identical: MD5 **cc2839afef94f540eb27f3d2819f0322** before/after. The installed wrapper preserves exactly these nine current kinds:

1. `failed_run`
2. `reference_refresh`
3. `reference_overdue`
4. `crm_failures`
5. `exclusion_review`
6. `qa_backlog`
7. `deletion_request`
8. `staff_mfa_removal_blocked`
9. `ai_model_retiring`

Existing `queue_missing`, `queue_recovered` and `upload_timeout` branches are retained. V2 summaries are additive; no historic rows were removed/backfilled. Four exclusion matches awaiting review remain in the source data at postcheck; failed runs, failed reference rows and pending deletion requests counted zero at that check. No alert-source test record was injected.

**Verification limit:** the restricted read tool refused execution of the protected legacy feed function. A genuine Admin feed session could not be verified. Unchanged legacy definition plus additive wrapper proves the query paths were retained, but is not a before/after signed-in feed screenshot or proof of receipt. Do not describe every visible historical alert as independently UI-checked; time-window expiry or concurrent data changes can alter a live feed independently.

## Preview caller integration

Updated current daily jobs, reference refresh/worker, cron reference-failure callback and shared alert helper from the saved v2 changes, preserving newer code and RevControl branding. The extended-alert catalogue entry is default OFF. The original engine retry/final notices remain untouched; duplicate snapshot failed-run mail is removed in favor of those existing emitters. Unrelated health notices retain existing timing.

These server-code changes are **preview only** until a separately approved publish. The live database feed changes immediately; the published app's old workers continue their old delivery behavior until code publication. Do not infer live v2 email dispatch from installed SQL alone. No test mail/Slack/worker was invoked today.

Undo remains `docs/reviews/2026-11-16-admin-alerts/v2/undo.sql`; coordinate caller rollback, preserve evidence/columns and do not assume undo can recall emails or permit an unchanged reapplication.

## Remaining Admin acceptance

In a normal Admin session with required two-step, open the dashboard, refresh the feed, check each presently applicable legacy notice and compare source event/time windows, including the four current exclusion matches. Confirm all three queue/upload branches and new standing summaries with safe synthetic fixtures only. Do not invoke alert delivery until exact approved recipients are independently verified. This signed-in acceptance remains outstanding.