# Item 34 — conversion/rotation plan, not applied

Current job 6: monitoring-monthly, active, `0 6 3 * *`, managed modern route `/api/public/jobs/monitoring-monthly`, body `{ "kind": "monthly" }`. Runs on the third at 06:00 UTC (11:00 Karachi); managed timing can spread about 30 seconds. Do not keep both schedules active.

`call_app_job(text)` already posts `{}` to the stable production `/api/public/cron/<job>` with the private database token. `cron_token_ok(text)` reads the same row; rotation needs no app-secret synchronization. Existing `/cron/$job` rejects monitoring-monthly because it is absent from JOBS. Existing managed handler calls runMonthlyMonitoring directly.

## Small code diff (proposal only)
In `src/routes/api/public/cron/$job.ts` add `"monitoring-monthly": []` to JOBS. After existing token verification, before the loop:
```typescript
if (job === "monitoring-monthly") {
  const { runMonthlyMonitoring } = await import("@/backend/fns/monitoring.server");
  try { return Response.json(await runMonthlyMonitoring(db)); }
  catch { return Response.json({ code: "MONITORING_JOB_FAILED" }, { status: 500 }); }
}
```
Preserve all existing token, role, queue, month/idempotency and TEST/outbound gates. Never accept the old managed bearer on the private-token route. Remove `src/routes/api/public/jobs/monitoring-monthly.ts` only in a coordinated deployed release.

## Conversion blocker
Platform rules forbid hand-authoring HTTP schedule SQL for managed apps. The structured update tool can change its relative target, but still sends the managed bearer, which this private route rejects. Thus a direct cron.alter_job rewrite or a new hand-authored cron.schedule(call_app_job(...)) is NOT an approved/supported implementation through available tools. Do not pretend that deletion plus handcrafted recreation is a supported conversion.

Desired replacement job command is `SELECT public.call_app_job('monitoring-monthly');` at the unchanged cadence. A platform-supported managed-to-SQL conversion is required before this plan can be applied. Supported alternative: keep the managed job and move its target with the structured update tool to a separately managed-authenticated handler; this does NOT satisfy the requested private-token retirement. No conversion/schedule SQL is supplied as executable.

## Order after conversion becomes supported
1. Capture safe schedule metadata and live function/ACL definitions; fresh backup/SQL approval.
2. Publish compatible private route before changing scheduler target (Fiza publishes; no publish now).
3. Stop/remove job 6 using structured delete with expected name; create supported replacement, same cadence, no overlap.
4. Privileged rotation statement in cron-rotation.proposed.sql, no token values returned.
5. Synthetic token tests: old private token401, new private token accepted, managed credential rejected on private route, old jobs URL404 after publication, unchanged monthly queue behavior. Verify other private cron jobs still authenticate; rotation affects all of them.

Rollback: restore schedule through supported metadata tools, not raw stored HTTP command. Restore old handler release if required. Rotate FORWARD to a new token; never restore or expose retired secrets. Removing this route retires this use of managed auth, not the platform-wide managed credential itself.
