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
| Surviving synthetic Summit completion | admin_finish_summit_demo (live function confirmed) | Blanket trigger WOULD block its synthetic 835 provenance insert; narrow safe exception still required |
| Admin reference reload | refresh-reference.server.ts dynamic writes to reference tables | Not a files insert; unaffected |
| Admin staging seed/reset | staging-data.server.ts | No file insert; cleanup only, unaffected |
| Direct synthetic fixtures | financial_preservation.sql; upload_replace_atomic_and_appeals_export.sql | Blanket trigger blocks; provision current synthetic acceptance or narrow provenance mechanism |
| Golden CI registration | ci_golden_engine.ts signs old ci version | Must update synthetic acceptance setup; never exempt genuine upload path |

## Safe revision before implementation
Do not exempt service_role, is_test, filename, or browser-supplied intake_purpose: these also carry practice PHI or are spoofable. Keep the universal BAA backstop on practice-content paths. For the one proven non-PHI production-database path, use a trigger-validated, transaction-bound marker set only inside the existing authenticated/MFA-gated exact-Test synthetic completion function; revalidate designated org, active batch, and exact synthetic row relationships. Preserve its synthetic data and all engine/math code. This adds narrowly scoped guard/completion plumbing and needs a full reviewed SQL diff before application; current unconditional trigger proposal remains HELD.

Completed accepted agreements, old PDFs, report/audit math and real-upload OFF remain unchanged. Coordinate current-version helper and legacy-signing retirement with new UI/handler publication; there is a short deliberate re-acceptance block between migration application and Fiza publication. Never claim literal atomicity across database and app deployment.
