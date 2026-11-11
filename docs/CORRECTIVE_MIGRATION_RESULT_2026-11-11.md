# Corrective sequence — 11 November 2026

Backup confirmed rcm-audit_261111.backup11:07UTC; uploadsOFF; no publication.

|Change|Journal UTC / catalog checked UTC|Outcome|
|---|---|---|
|0140 grants correction|14:11:13.970 /14:11:40.512340|PASS. No user table grants; helper postgres+authenticated only; existing policy/function/audit fingerprints unchanged. Sole report-view caller switched to receipt helper with per-page visit UUID.|
|0139 BAA|14:12:19.315 /14:12:44.731475|PASS. Service-only PDF recorder; email trigger catches queue failures, records baa_email_skipped, never aborts signing even if skip logging fails. Existing function and policy fingerprints unchanged. PDF caller records stored path; no email replay.11synthetic BAA testsPASS.|
|Tier1 usage|14:13:30.898 /14:14:01.663931|CatalogPASS. Nullable run_id/ON DELETE SET NULL,prompt_version integer,explicit REVOKE/RLS/service-only policy. Usage writer added per transport attempt. Later full-suite failures caused writer rollback/stop.|
|0144 reapply|14:15:36.794 /14:16:08.204752|PASS. Eight entrypoints revoked,five table SELECT revocations,null branding. Client/server gates503ENTERPRISE_DISABLED. Ten quarantine assertionsPASS; ten original assertions retained skipped.|

## Full-suite failure and stop
Initial full-suite863VitestPASS/3FAIL/14SKIP;6BunPASS/5SKIP. Three failures in tests/ai-connection.test.ts:active prompt metadata response,credential error signal assertion,numeric rejection outcome. Existing synthetic narrative DB mock does not implement ai_summary_calls insert/update, so new mandatory reservation throws before provider fetch and maps toDEPENDENCY_UNAVAILABLE. This is a test-fixture compatibility issue; no live summary acceptance proved. Per first-failure instruction, did not update mocks or continue: reverted all Tier1 writer/metric/UI changes.

Exact guarded DROP undo attempted but tool still rejected ban-drop-table despite user reporting Ask each time. No approval_required card was returned, so there is no actionable approval card to open. Safe access rollback applied drizzle0147/source0148: all app-role grants revoked,empty table marked deprecated. Table remains (not exact schema undo), usage_rows0. No summary/AI call/audit rerun ran against live data.

After revert full suites863VitestPASS/14SKIP +6BunPASS/5SKIP =869PASS/19SKIP/0FAIL. Ten extra skips are deliberately retained original Enterprise enabled-mode assertions. PreviewbuildOK14:18:41UTC. Final14:18:50read:usage0,appgrantsnone,uploadsOFF,reporthashunchanged. Historicalauditfingerprintc358c7097dfe0cbccddb2582175075e6 unchanged;one new event after14:17:01 (not caused by a migration here). No claim of immutable full-rowcount during concurrent preview use.

## Exact undo captures
0140.corrective-undo.sql (disabled helper/comment baseline; table ACL unchanged),0139.exact-undo.sql (original trigger+grants,remove absent helper),tier1.exact-undo.sql (guarded empty DROP),0144.reapply-before.json matches saved0144.before.json and exact undo. All in docs/reviews/2026-11-11-application. Migration mirrors source0144/0145/0146/0147/0148 are byte-exact;journal versions differ from reviewed logical item labels and remain contiguous.

## Screen checklist — Fiza's own account
1.0141:Summit Data quality matches baseline counts/score/blockers;Appeals loads without timeout.
2.0140:open a published report,refresh its content twice without leaving;one view_report event. Leave/reopen;one more. No prior audit event changes. Check latest published report and historical version separately.
3.0139:synthetic practice owner signs BAA;signing success even mail unavailable;PDF accessible through signed portal download,stored org/baa/agreement.pdf path. Queue-failure path must appendbaa_email_skipped;no email replay. Existing testBAArepair waits until after publish if deployed code needed.
4.0144:normal practice screens produce no Enterprise data requests;normal report page/PDF/email preview still work without partner branding. Enterprise documented GET endpoints return503ENTERPRISE_DISABLED before tenant data. No new errors from background Enterprise calls.
5.Tier1 NOTREADY:writer reverted/tabledisabled. Do not run an audit or claim dashboardcost accepted. Retry needs mock adaptation approval and usable exactundo permission; synthetic summary-only acceptance still unrun.

## Files
Application:Report.tsx,baa-download.server.ts,api.ts,enterprise.ts,PortalLayout.tsx,enterprise.server.ts,enterprise-api.server.ts,send-email.server.ts. Tests:baa-download.test.ts,enterprise-api.test.ts,enterprise-key-mfa.test.ts,enterprise-errors.test.ts(enabled-mode mock retained),sql/role_isolation_matrix.sql(server-only receipts/usage). Tier1 helper/tests/metric/dashboard modifications reverted. Migration files/types/journal/source mirrors,undo/review records androadmap retained. No secrets added.
