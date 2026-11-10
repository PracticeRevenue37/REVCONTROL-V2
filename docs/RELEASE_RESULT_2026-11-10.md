# Release result — 10 November 2026, 14:43 request

## Publication
Publishing requested for https://rcm-audit.lovable.app. Public URL served after request; no deployment identifier is exposed, so exact artifact identity is not independently proven. Existing Main checkpoint inventory is in PRE_PUBLISH_STATUS_2026-11-10.md: public SSR/metadata/layout; upload/reference/security safeguards; AI strict-output/model/attribution and coder tools; admin/auth/retention verification; recovery wording/scaffolding; product/enterprise/feed safeguards; CI/dependencies/documentation. No new application code was edited for this release. Later documentation is not part of the scheduled snapshot.

Held report 8af1b3f4 remains unpublished, with exclusion review hold. No report release, clearance, feature-switch write, SQL or reload performed.

## Compliance: exact lists and snapshot caveat
Both report payloads show the same six high compliance items:
1. Alice Smith NPI not found in NPPES.
2. Bob Lee NPI not found in NPPES.
3. liza has no NPI.
4. Six duplicate billed lines.
5. Ten lines without diagnosis.
6. 17000 + 17004 prohibited combination on five encounters.

Nov4 stored headline high=10; Nov10 stored headline high=8. These are saved scoring counts, not counts freshly derived from the displayed list. Live score_audit counts compliance/overcode findings; sync_exclusion_findings removes cleared matches. Nov4 four possible matches were Alice LEIE/SAM and Maria LEIE/SAM, all subsequently cleared Nov4. Nov10 Alice's two were already cleared; Maria's two remain pending. This accounts for 6+4 versus 6+2. The two-item difference is Alice's clearance timing, NOT Maria alone. Both displayed payload lists exclude pending matches and contain six high compliance entries; current source findings are six Nov4/eight Nov10. Historical pre-clearance finding rows are not retained, so the ten-item historical list is reconstructed from saved count plus recorded exclusion decisions, not ten extant finding rows. No unrelated core compliance drift found. Dollar calculations unchanged.

## Checks
- 784 Vitest passed, 4 skipped; 6 Bun passed, 5 skipped; 6 Python passed: 796 passed, 9 skipped, zero test failures with intended runners. Initial Vitest invocation wrongly included two Bun-only files, producing two runner import failures; corrected invocation passed.
- ESLint: 46 existing errors, 52 warnings, identical known file/count baseline. No application-source changes in this turn, hence zero new lint errors.
- Latest preview build OK.
- Signed-out live: homepage, pricing, free-audit, sample reports, privacy, terms, security, API docs, login all HTTP200 and nonblank with page-specific metadata. Dermatology sample alias redirects to the existing sample-report page. Initial free-audit/login network-idle waits timed out on external activity; DOM-content rechecks returned200 and rendered correctly. No page runtime errors captured.
- /api/public/health HTTP200, status ok; reported database/storage/AI/email/queue/CRM ok and zero waiting/running jobs. These are endpoint-reported states, not independent provider delivery tests.
- All eleven checked responses contain CSP, HSTS, frame DENY, nosniff, referrer and permissions policies. script-src has nonce/strict-dynamic and no unsafe-inline.
- Fresh database security scan completed; no active critical findings surfaced; ignored findings untouched. Code/dependency persisted scans stale; deeper current-code scan not run. Recommend fresh deeper scan before broad sharing.
- Signed-in checks reserved for Fiza. Staging fixed-date golden/RLS unavailable, accepted release risk; no pass claimed.

## Switches
Read-only confirms report_history, release_notes, feedback, ai_connection_test ON100%. quick_wins, billing, status_page OFF; missing recovery_autopilot, overturn_rate_suggestions, safe_file_archival, canonical_recovery, admin_failed_signins default OFF. uploads.accept_real=false. Existing free_report_trim ON100% and summit_demo ON0% unchanged.

## LEIE live evidence
Live ref_reload_runs: Nov5 14:28:52.118258–14:28:52.615340 UTC; failed, LEIE_RELOAD_FAILED, processed0, source_total/version absent. Live audit log records ops:alert:reference_reload_failed at14:28:58.003286UTC. Published runtime log search returned no entries: tool covers only the last hour, not Nov5. Current source URL https://oig.hhs.gov/exclusions/downloadables/UPDATED.csv; historic request URL, HTTP status and original exception were not stored in accessible job row, so unavailable and not inferred from local TLS. No reload attempted; current active list preserved.

## SQL / rollback / blockers
Applied NONE; therefore no SQL rollback executed or required. Backup phrase remains literal [TIME, DATE], not an actual snapshot timestamp. Need actual newest UTC timestamp from More → Database → Manage → Backups before financial writes.
Prepared bounded Summit reset and restore SQL exists in docs/SUMMIT_LEDGER_RESET_PROPOSED_2026-11-10.sql and docs/rollback/2026-11-10_summit_ledger_reset_rollback.sql. Reset snapshots latest817 ledger rows/four events and restores only into empty ledger. Original817/three-event archive preserved. Live ledger still817/$46,534.75. Package explicitly excludes canonical upsert/publication guard; identity-based exclusion replacement also lacks complete reviewed SQL. They cannot safely be represented as ready-to-apply transactions. No partial reset performed. Full executable packages and rollback review required; actual republish adds-zero test NOT RUN, and held report will not be used for it.

No secrets needed for completed public checks. Signed-in verification, actual backup timestamp, full SQL/rollback and old hosted LEIE logs remain outstanding.
