# Az Family Health report — code complete, database-dependent completion held

Latest saved run: `f7c83ce8-1550-4c22-b20c-a0ee86d5cf8d`, completed 2026-12-01 16:07 UTC. No new hosted run was started. No publication, SQL application, source data edits, engine changes or existing-RLS changes.

## Root causes
- `report_for_viewer` calls `report_locked_for_caller`, which classifies Test Free organizations as ordinary Free. `report_free_view` removes the full saved A/R, supplemental, workflow and narrative sections. They are present in the actual full latest payload; this is not uniformly a missing-snapshot problem.
- `build_report_payload` never persisted `data_reviewed` or all-payer `no_payer_response`. Do not invent historical counts from mutable current inputs in the browser.
- `src/lib/report-to-rcm.ts` sliced compliance to six items, including enrollment findings whose severity could have been Free-redacted, hiding Jordan and later CO-11 evidence.
- Three provider-specific 96127/G0439 findings are tied in priority and have indistinguishable titles. They remain 4/4/2 in all four inspected runs, not an engine regression. Presentation now groups all ten with provider breakdown, independently of input order. All nine zero-dollar CO-11 diagnosis slices are grouped, retaining the three F41.1 claims. Scores and retained financial findings are not grouped.
- `parse-file` also returns HTTP409 for a busy upload slot; `invoke` previously discarded its `message`. Busy is now explicitly explained, not incorrectly treated as a duplicate. Exact content duplicates retain zero canonical writes and display “This file is already uploaded”.

## Actual evidence, not a new Preview audit
| Item | Observed result | Completion boundary |
|---|---|---|
| Data reviewed | Parser/writer + read-only: 1,147 claims; 2,022 lines; $252,315 billed; $102,189.95 paid; 139 denied=110 full+29 partial | Old run has no saved count snapshot; proposed0187 captures new Test runs only |
| A/R | Saved full report and corrected v2 CSV: $43,357.90; five exact buckets; eight payer rows; as of2026-11-30 | Test access SQL held; UI/PDF formatting fixed |
| Appendix A/B | 38 recorded recoverable finding line IDs still resolve; underpayments0/$0 | Proposed masked per-run appendix held; legacy RPC also blocked by Test Free pre-request gate; B says No underpayments found |
| Rejections/adjustments | Saved:69 rejected,11open(alllate),58fixed,53fixedlate,5.78days,6.02%;1804 remittance records containing adjustments | Saved full data exists; Test access held. Adjustment count is not a wrong-write-off assessment |
| No response | Actual v2 writer/read-only/isolated SQL:34claims/$7290+11 rejected-open, payer counts8/7/5/5/4/3/2 | New per-run snapshot held; not inserted into old report |
| Questionnaire/benchmarks | Saved questionnaire source, risk46; seven existing benchmark rows | Test access held; no Family medicine E/M benchmark was fabricated |
| Executive summary | Full saved Claude paragraphs and next steps preserved | Test access held; no new AI call |
| Compliance | Jordan's6 enrollment-denial lines, recordedMedium; full paged finding coverage | Presentation fixed; unredacted Test view waitsSQL |
| CO-11 | Nine slices,12claim outcomes including99213/F41.1x3,one presentation group | No engine/denial math change |
|96127/G0439|10=Alex4+Jordan4+Riley2 in all inspected runs|Deterministic grouping fixed; original source findings retained|
| Duplicate upload | Hash-skip zero canonical writes; friendly duplicate text; busy409 correctly separate | Synthetic regression passed; genuine browser upload not repeated |
| Golden | Exactv2ZIP+107rateXLSX+69rejectionXLSX+correctedAR sealed and exercised offline | Offline CI tests, not real isolated engine recalculation or hosted audit acceptance |

## SQL
Full proposed block plus commented undo: `docs/AZ_REPORT_SNAPSHOT_PROPOSED_0187.sql`; displayed in `.lovable/reviews/az-report-snapshot-sql.md`. Requires fresh backup and explicit go. No tables added; existing RLS stays byte-identical. Test-only access exception retains server session/tenant checks and appendix step-up/logging. Real Free restrictions remain. Snapshot helper is private and attaches aggregates after narration through the report INSERT boundary; no patient data to AI.

Exact function-body local proof used anonymous numeric rows derived from the actual v2 parser/writer, rolled back, and checked1147/2022/252315/102189.95/139=110+29,34/7290+11,invaliddatefallback,versionreuse,real-orgunchanged. Full hosted access/role matrix, appendix endpoint transport and migration execution remain unverified.

## Tests
- Vitest:221files;1632passed,14skipped,0failed.
- Bun:6passed,5staging-onlyskipped,0failed.
- Eight synthetic browser checks:390/1024/1440lightdark,admin1440light,realFree390light. No sample substitution, no page errors/overflow. Synthetic interception is not live-auth acceptance.
- Latest saved report PDF generated; original payload unmodified.
- Preview compilation OK; no manual build/typecheck.
- Source golden seals `Synthetic_PreRun_Ready_v2.zip` SHA256 `a03149878aec182fa61e37cc7269580635f86ef7a4dad0cf6e223fbd8ac5195f`. Obsolete v1 omitted after user correction. No altered financial fixture values.

## Remaining
Apply reviewed0187 only after go; then Fiza must run a new audit in her genuine Preview session and verify own-report/PDF readback. Minted sessions fail the standing session-ID check; no security bypass or synthetic hosted write was attempted. Item0186/eight requests remain held. Not ready to Publish the complete request, and publication was not requested.
