# ICD-10 service-date release fix

## Applied migrations (exact SQL in files; already applied once)

| Live migration                                                   | Exact source mirror                                                      |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------ |
| drizzle/migrations/0104_icd10_effective_dated_releases.sql       | supabase-source/migrations/0106_icd10_effective_dated_releases.sql       |
| drizzle/migrations/0105_icd10_select_release_by_service_date.sql | supabase-source/migrations/0107_icd10_select_release_by_service_date.sql |
| drizzle/migrations/0106_icd10_saved_import_progress.sql          | supabase-source/migrations/0108_icd10_saved_import_progress.sql          |

Live ledger: 107 entries after this task. No other migration applied this task.

## Loaded releases

- FY2026 October: [CMS archive](https://www.cms.gov/files/zip/2026-code-descriptions-tabular-order.zip), 2,204,985 bytes, archive SHA256 `55a9124a27ca78a4a5c41e1101eda064ec2e08d105ff9e78d1fbd1a83298ef11`, 98,186 order rows / 74,719 billable. Effective 2025-10-01 through 2026-03-31 inclusive. Import 110.662 seconds.
- FY2026 April: [CMS archive](https://www.cms.gov/files/zip/april-1-2026-code-descriptions-tabular-order.zip), 2,242,530 bytes, archive SHA256 `4fd9d8b37f02ab42827c7e7be30595c005b0cc3a6bae7a515e3f4c86b6918688`, same row counts. Effective 2026-04-01 through 2026-09-30 inclusive. Import 106.650 seconds.
- Both archives contain byte-identical order TXT: SHA256 `6dc95c9c7e96c734806e1682f4bf9df76251d60e99199bba0d375ba3dd11026b`. Database checksum_kind is order-file, not archive.
- Existing FY2027 rows preserved: 98,403 / 74,879 billable, effective 2026-10-01 onward, no checksum fabricated (legacy-unverified).

## Scope

Only diagnosis release selection changed in engine_icd10, including its unspecified lookup. Same definition, denominator, thresholds, missing-DX calculation and LCD logic. Other engines and dollar calculations untouched. Old ref_icd10 retained for existing consumers.
New RLS tables admin-readable, service-write only; import RPCs service-only. Activation checks counts, billability, canonical codes, descriptions and period overlap. Loading rows never enter diagnosis selection.
Initial approved load used sequential 500-row writes with no concurrent imports. Subsequent importer persists 5,000-row parts and processes one per minute tick with 500-row writes; failure leaves previous active releases intact.

## Verification

- 19 synthetic Vitest tests pass (release boundaries, unknown-release refusal, damaged parser input, bounded saved part, complete activation only, failure preservation, existing reload/queue regressions).
- Live read-only diagnosis predicate on Summit: invalid lines **0**, missing-DX lines **10**.
- Live service-date unspecified lookup: Alice **18.15%**, Bob **37.89%**, unchanged. These still differ from golden expectations; definition change was not approved.
- Official file parsing/counts and activation succeeded; no engine/audit rerun initiated.

## Remaining

No active real user preview session is available, and admin has no supported new-audit start for another organization. Owner must start the full golden run through the normal authenticated UI, or make existing admin rerun controls available. Do not mint a replacement MFA session or create an unauthenticated start action. Full report/all-metric comparison remains unverified.
No publish, new secrets, golden-file edit, claim data edit, or exclusion review/release.
