# Current-BAA file-insertion review

Repository inventory plus live function-name/definition confirmation for register_file, register_connector_file, register_scrub_file, register_scrub_connector_file and admin_finish_summit_demo. No data changed. External writers not present in this repository remain unverified.

| Path | Writer | Current BAA required by new gate? |
|---|---|---|
| Browser audit upload | src/lib/api.ts -> register_file | Yes; storage/batch/current helper also gate it |
| Connector audit drop | connectors.server.ts -> register_connector_file | Yes; historical-any-BAA check currently insufficient |
| Browser pre-submission/scrub | ClaimScrubber -> register_scrub_file -> register_file | Yes; intake purpose is set after insert |
| Connector pre-submission/scrub | register_scrub_connector_file | Yes |
| ZIP children | parse-file.server.ts:1764 | Yes; add precheck/cleanup because child object is stored before row insertion |
| Tier2 chart/bulk notes | tier2.server.ts:189 | Yes; service-role insertion is not a BAA exemption |
| Disabled Summit builder | summit-demo.server.ts returns410 | No reachable insert |
| Surviving synthetic Summit completion | admin_finish_summit_demo (live function confirmed) | Blocked until Summit owner re-accepts after publication; normal org, no exception |
| Admin reference reload | refresh-reference.server.ts dynamic writes to reference tables | Not a files insert; unaffected |
| Admin staging seed/reset | staging-data.server.ts | No file insert; cleanup only, unaffected |
| Direct synthetic fixtures | financial_preservation.sql; upload_replace_atomic_and_appeals_export.sql | Provision a proper current-version agreement plus linked details in fixture setup; no bypass |
| Golden CI registration | ci_golden_engine.ts signs old ci version | Must update synthetic acceptance setup; never exempt genuine upload path |

## Safe revision before implementation
Do not exempt service_role, is_test, filename, intake_purpose or transaction markers. Fiza rejected the synthetic exception on Nov12 at 08:27 UTC. Keep the trigger unchanged and unconditional; leave admin_finish_summit_demo unchanged. Summit stays a normal org, and its owner re-accepts through the new screen after publication. Until then file-inserting synthetic paths are deliberately blocked.

After the backup line authorizes implementation, synthetic fixtures must provision a proper current-version agreement plus linked details row in their setup before inserting files. Both records must satisfy the deferred completeness guard in the same transaction. No live Summit acceptance is to be created by tests. Fixture changes and executable acceptance checks await authorization.

Completed accepted agreements, old PDFs, report/audit math and real-upload OFF remain unchanged. Coordinate current-version helper and legacy-signing retirement with new UI/handler publication; there is a short deliberate re-acceptance block between migration application and Fiza publication. Never claim literal atomicity across database and app deployment.
