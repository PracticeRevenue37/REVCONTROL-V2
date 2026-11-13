# Ordered database application — 13 November 2026

## Backup gate
- Bucket: `database_export_13_11_26`, `public=false`.
- File: `rcm-audit_261113.backup`, 19,248,526 bytes (metadata size and contentLength agree), HTTP 200.
- Object lastModified: 12:42:26 UTC; completed object registration: 12:42:31.811004 UTC.
- Storage evidence confirms a completed uploaded object, not successful restoration or export-content integrity. No restore test or database dump performed.
- Real uploads OFF before and after execution.

## Item 1 — PASS, retained
- Migration `0157_leie_activate_except_counts.sql` applies the reviewed definition.
- Local comparison confirms only added/removed count queries change, with EXCEPT on the same nine columns.
- Live prior definition fingerprint matches saved undo: `f14d516636e213b0935cfb326c56f164`.
- Installed definition fingerprint matches proposed definition: `5c32246584114a5b27eb967679bb672c`.
- ACL unchanged: owner postgres and service_role EXECUTE only. Active rows remain 80,583; zero duplicate nine-column identity groups at preflight.
- No activation or reference refresh invoked.

## Item 2 — strict grant check FAIL, undo applied
- Migration `0158_monitoring_dispatch_months.sql` installs reviewed table and function; November record added separately through the data tool using verified original run timestamp and count 1.
- PASS: RLS enabled; anon/authenticated table access denied; dispatcher EXECUTE restricted to service_role (plus owner); November row exact.
- FAIL: resulting table ACL additionally contains `sandbox_exec=ar/postgres` (SELECT/INSERT). This platform-added grant does not match requested service_role-only grants.
- Ran reviewed undo as migration `0159_monitoring_dispatch_undo.sql`; removed November cutover row using its reviewed DELETE.
- Verified: service_role/anon/authenticated cannot execute dispatcher; November rows=0. New table and deprecated function retained as reviewed undo requires, including the unexpected sandbox_exec table privilege. No additional corrective SQL is approved or applied.
- Old monthly schedule remains active and unchanged.

## Items 3 and 4 — STOPPED
- Job 6 monitoring-monthly still exists, schedule `0 6 3 * *`, target unchanged.
- No idle table/function applied. Live session definition captured read-only; unchanged fingerprint `acc9c906f84260e7a6c2483d283be22f`.
- No changes to existing policies, Review queue, report 8af1b3f4, audit engine/math, tokens or publication.

## Files and tests
- Exact migration mirrors added in supabase-source/migrations for 0157–0159; SQL isolation matrix extended for worker-only monitoring/activity history and activity RPC privileges.
- Full offline suite: 171 files passed; 1,175 tests passed, 14 skipped, 0 failed. No live synthetic fixtures, dispatch/queue/AI/email calls or hosted role tests.
- Migration history inspection tool exceeded its inspection limit; latest database journal rows were read instead. Mirror consistency test passes.
- Open decision: separately reviewed correction for sandbox_exec grant before retrying item 2; items 3–4 remain blocked by ordered-stop instruction. No token or secret required.