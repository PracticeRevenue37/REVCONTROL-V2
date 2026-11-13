# Approved direct-grants sequence — 13 November 2026

Backup reverified: private database_export_13_11_26/rcm-audit_261113.backup, 19,248,526 bytes, completed 12:42:31.811004 UTC. Real uploads OFF before and after.

1. PASS: 0162_monitoring_dispatch_restore_direct_grants.sql restores the reviewed dispatcher. Table and function direct ACLs contain postgres/service_role only; RLS enabled. November completion restored separately through the data tool: 2026-11-01, completed_at 2026-11-03 06:00:05.140837 UTC, runs_enqueued 1. No audit launched. Platform-wide reader/writer/superuser access accepted as instructed.
2. PASS: managed schedule job 6 monitoring-monthly deleted through the supported schedule tool; fresh listing contains seven other unchanged schedules. This tool action has no numbered SQL migration.
3. PASS: original security_session_valid recaptured immediately before application, fingerprint acc9c906f84260e7a6c2483d283be22f. 0163_security_session_idle_activity.sql applied the reviewed 15-minute staff/60-minute practice idle rule and 60-second server activity throttle, retaining the 12-hour session ceiling. Table direct grants owner/service_role only; sandbox_exec absent; RLS enabled. security_session_valid retains owner/authenticated/service_role EXECUTE; security_note_activity grants owner/authenticated EXECUTE only.

All 69 session policies retained identical fingerprint fe43fec4c468b2330081e5aa613b1acb and SELECT wrappers. No undo required. Both migration mirrors match applied files byte-for-byte. Existing role-isolation matrix already includes both service-only tables. Activity reporter tests: 4 passed. Genuine hosted session expiry and the next scheduled monitoring return have not been exercised. Existing old sessions use original creation time and may need to sign in again.

No publication, token rotation, AI calls, chart-review resets or audit-math changes.

Offline full suite: 1,174 passed, 1 failed, 14 skipped. Failure is the unrelated upload-reminder exact two-day boundary test (fixture takes Date.now after the handler captures its clock). Isolated rerun: 17/17 passed; no test or email code changed. This does not fail the requested database postchecks; migrations retained. Build OK. Hosted session-expiry and disposable SQL role-matrix execution remain unverified.