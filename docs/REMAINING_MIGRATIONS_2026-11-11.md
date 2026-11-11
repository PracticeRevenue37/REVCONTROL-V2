# Remaining migration execution — 11 Nov 2026

## Stop outcome
0140 applied (drizzle0141/source0142, journal14:03:30.238UTC) but failed catalog acceptance14:04:00.539168UTC: report_view_receipts had authenticated ALL privileges although the draft grants only service_role. The function also inherited service_role EXECUTE; the table authenticated grant violates the explicit private-table draft. Existing RLS protected rows, but grants did not match: stop, not acceptance.

Exact undo captured before application: docs/reviews/2026-11-11-application/0140.exact-undo.sql. Both objects were absent before application. Exact DROP undo was attempted and rejected by migration permission policy (ban-drop-table), so it did NOT execute. No placeholder migration created.

Safety disable applied as drizzle0142/source0143 (journal14:04:25.759UTC): revoke function access from all app roles, revoke table access from PUBLIC/anon/authenticated, mark both unused objects deprecated. Checked14:04:53.543357UTC: function only postgresEXECUTE, table only postgres/service_role/sandbox_exec, receipts0. This is an access rollback, NOT an exact schema rollback: empty table/function/policy remain. No application caller was changed. No BAA/Tier1 migration/code/repair/AIcall/auditrerun/publication.

Existing public function fingerprint excluding new helper8b9dcb96717eba66ade5b2297a2cb2ef, policies excluding new table4fdfc9605fc0d4a64da3898a3f899642, historicalauditc358c7097dfe0cbccddb2582175075e6,reports2bb8d4ddca1a323fac5e8155b8b49600 unchanged. UploadsOFF.

## Tests
After stop863Vitest passed/4skipped +6Bun passed/5skipped =869passed,9skipped,0failed. Latest previewbuildOK14:04:41UTC. Genuine screens unverified; no synthetic interception claimed as real acceptance.

## Enterprise read-only classification
Evidence:/tmp/enterprise-check.log, preserved names/statuses from the previous0144 check. No tests or Enterprise source changed in this task. All failures are Enterprise-enabled-path expectations; none tests a normal practice report/PDF/email path. Denial tests still deny via503, but no longer reach their expected401/403/429 branch. Update quarantine-mode expectations separately while retaining enabled-mode authorization coverage if Enterprise is restored.

|File/test|Expected vs received|Classification|
|---|---|---|
|enterprise-api: anonymous API call is denied|401→503|Enterprise enabled authentication path expectation|
|enterprise-api: credential cannot select another organization|403→503|Enterprise enabled tenant authorization path expectation|
|enterprise-api: expired credential is denied|401→503|Enterprise enabled credential check expectation|
|enterprise-api: revoked credential is denied|401→503|Enterprise enabled credential check expectation|
|enterprise-api: wrong scope is denied|403→503|Enterprise enabled scope check expectation|
|enterprise-api: own report lookup uses key organization rather than caller report tenant|404→503|Enterprise enabled summary RPC path expectation|
|enterprise-api: own published report reads back|200→503|Enterprise enabled summary availability expectation, NOT standard report page|
|enterprise-api: rate limit refuses further reads|429→503|Enterprise enabled rate-limit path expectation|
|enterprise-key-mfa: password-only step-up cannot create an owner API key|403→503|Enterprise enabled key-MFA denial expectation|
|enterprise-key-mfa: verified two-step plus fresh step-up can create an owner key|200→503|Enterprise enabled key creation expectation|

No standard-feature regression was established by these10tests; that is not proof that normal report/PDF/email screen acceptance passed.

## Future screen checklist — not ready to run
0140 disabled;0139/Tier1 absent. Do not certify these checks yet or rerun any audit.
-0140 after corrected migration/caller:open published report,refresh content twice during same visit=one view_report event; leave/reopen=new event; historical audit rows unchanged. New visit is page opening, not refresh/re-render retry.
-0139 after installation: synthetic practice owner signs BAA; signing succeeds even email queue fails; PDFdownload works and path recorded org/baa/agreement.pdf; skip audit event appears on queue failure, no duplicateemail. Existing testBAArepair remains deferred, no replay.
-Tier1 after installation:specially authorized synthetic summary-only call (no auditrerun) writes model,promptversion,input/outputtokens,duration; ControlCenter Tier1cost matches configured $3/M input+$15/Moutput; no usage=No data yet.

Exact schema rollback requires Execute backward incompatible database migrations permission allowing DROP (Ask each time). Until then current access rollback keeps the unused helper unreachable. Source mirrors byte-identical, numbering continuous. No secrets needed.
