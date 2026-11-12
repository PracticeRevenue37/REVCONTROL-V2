# Existing private-token hourly job: feasible alternative, proposal only

Fresh safe schedule metadata: rcm-hourly id1 active `17 * * * *`; audit-worker id4 active each minute; monitoring-monthly id6 active `0 6 3 * *`, managed modern target `/api/public/jobs/monitoring-monthly`, body `{"kind":"monthly"}`. No commands or tokens read.

## Answer and timing
Yes. Reuse hourly job1, unchanged schedule/private credential, and make its existing authenticated handler call monitoring_dispatch_due. This avoids the unsupported managed-to-private HTTP schedule conversion in the earlier plans. The new check piggybacks on 24 existing calls/day: no additional schedule or database wakeup, but one small RPC per existing hourly invocation. At most one committed monthly dispatch, not one engine execution (queue retries unchanged). Target previous month on/after day3 06:00UTC; normally first eligible call 06:17UTC (11:17 Karachi), versus current06:00. Outages/failures retry next existing hour, up to about one hour after availability. Agree that17-minute shift before implementation; preserving exact06:00 would require a different existing cadence or supported scheduler change.

## Atomicity
SQL in cron.proposed.sql holds an advisory transaction lock, checks durable completed month, runs the existing tick, enqueues every newly created run using enqueue_audit_run, then records completion in the SAME transaction. Failure aborts all writes; overlapping request returns busy; lost acknowledgement after commit returns already_completed on next call. No committed running lease to strand. Existing minute worker performs engine work. No run_engine, report publication or Review queue calls added.

Zero eligible runs/no-data counts as completed: later-arriving data does not reopen that month. It does not backfill missed months. A whole invocation must fit transaction/runtime limits; volume acceptance required before application. Existing tick computes metrics and detects alerts synchronously (unchanged); this proposal is not a replacement audit engine.

## Important existing issues
Live tick still filters plan='monitoring', while the intended plan is Complete. Preserve it here; fixing eligibility is separately approved SQL, not silently included. Existing runMonthlyMonitoring commits its tick before enqueue and swallows enqueue errors; do not use it behind a process-memory once flag. Inspect existing stranded monthly runs before cutover; do not bulk re-enqueue failed audits. Current unique index audit_runs_monitoring_month_uq guards org/month but is not a global once guard.

Existing no-data tick can queue admin notifications; ordinary hourly maintenance may send pending mail. Future enabling is NOT email-free execution. No invocation/mail occurred in this review. Existing publication/review/TEST/nonproduction/outbound gates stay unchanged.

## Paired rollout, not performed
1. Fresh backup/full SQL approval + isolated tests; allocate next migration only on application, no number now.
2. Confirm current-month old dispatch and queue handoff; pause managed job6 through supported action (cron.alter_job active false is permitted). Retain exact schedule metadata for undo. No handcrafted HTTP cron SQL.
3. Apply new table/RPC, with no hourly hook deployed yet. If old monthly dispatch already completed, a separately reviewed/audit-logged cutover insert may mark this UTC dispatch month complete; never infer it from zero eligible rows or fake an enqueue count. Prefer cutover before next month's boundary if evidence absent.
4. Fiza publishes coordinated hourly hook and old route deletion while old managed job paused. Remove only jobs subtree (one route), not /api/public/cron or other public endpoints. Ensure no duplicate entry points run during rollout.
5. Verify old URL cannot execute and hourly+minute paths still authorized; delete managed id6 using delete_http_schedule(job_id=6,expected_name='monitoring-monthly') after fresh metadata confirmation. No managed secret rotation claimed; removing verifier route retires this application's use only.

No credential change needed. Existing private route accepts private database token OR explicit server service key; don't describe it as private-token-only. No new public date/org/force inputs. The scheduler Run once button invokes a job, not the idempotency guard: invoking hourly runs other maintenance too; don't test it on production.

## Synthetic acceptance before implementation/application
UTC before/after third06:00; month rollover; concurrent requests; failure after first enqueue rolls all back; lost acknowledgement; no-data completion; late data; unauthorized roles and managed-token rejection; unchanged hourly siblings; queue drain and limits; TEST and report gates; rollback preserving history. Extend tests/sql/role_isolation_matrix.sql for worker-only table/RPC. No live test copies. If isolated setup fails, stop DB work.

Undo in cron.undo.sql plus remove hourly hook and restore old managed route/schedule through supported tools, with exactly one active path. Revoking a new unused RPC preserves history; it does not undo completed audits or outbound delivery. No new secrets needed. All snippets unexecuted.
