# Pre-submission claim scrubber — implementation and verification

## What changed

837P/CSV draft intake is isolated from historical audit tables. Shared-reference SQL evaluates supported rule predicates; this is **not** the historical engines running in a new mode. No audit engine definitions or dollar calculations were changed. Practice and authorized staff worklists show SQL scores, top three factors, line fixes, unavailable checks, versioned corrections and masked CSV downloads. Connector dispatch respects the pre-submission purpose without claiming unavailable partner feeds work.

Scores are priority indices, not denial probabilities. Rule points are capped at 60, total at 100; own-practice exact payer/CPT/modifier history requires 20 adjudicated lines in 12 months. Missing history contributes no points but is disclosed. Weekly Estimated denials prevented counts corrected, fully checked, uniquely marked-submitted claims with baseline historical evidence—not dollars or proven outcomes.

## Exact live migrations / SQL

Applied once each; **already applied—do not rerun**. The files below contain the exact SQL.

| Live migration                                                             | Source mirror                                                                      |
| -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `drizzle/migrations/0051_pre_submission_claim_storage.sql`                 | `supabase-source/migrations/0053_pre_submission_claim_storage.sql`                 |
| `drizzle/migrations/0052_pre_submission_claim_evaluation.sql`              | `supabase-source/migrations/0054_pre_submission_claim_evaluation.sql`              |
| `drizzle/migrations/0053_pre_submission_claim_actions.sql`                 | `supabase-source/migrations/0055_pre_submission_claim_actions.sql`                 |
| `drizzle/migrations/0054_pre_submission_intake_registration.sql`           | `supabase-source/migrations/0056_pre_submission_intake_registration.sql`           |
| `drizzle/migrations/0055_pre_submission_claim_safeguards.sql`              | `supabase-source/migrations/0057_pre_submission_claim_safeguards.sql`              |
| `drizzle/migrations/0056_pre_submission_access_and_snapshot_integrity.sql` | `supabase-source/migrations/0058_pre_submission_access_and_snapshot_integrity.sql` |
| `drizzle/migrations/0057_pre_submission_correction_evidence.sql`           | `supabase-source/migrations/0059_pre_submission_correction_evidence.sql`           |
| `drizzle/migrations/0058_pre_submission_reference_applicability.sql`       | `supabase-source/migrations/0060_pre_submission_reference_applicability.sql`       |

## Main files

- `src/lib/claims/{types,input,scoring}.ts`: types, validation, test-only scoring oracle.
- `src/backend/fns/claim-scrubber.server.ts`: authenticated parsing/actions, tenant verification, private data and fixed-code failures.
- `src/backend/fns/{parse-file,connectors,registry,daily-jobs,phi-rekey}.server.ts`, connector types, shared security: purpose dispatch, remitted modifiers, retention and authorization-key rotation.
- `src/components/claims/ClaimScrubber.tsx`, portal/admin Claims pages and app/admin claims routes: worklist and correction/export controls.
- Portal/Admin layouts, ConnectionsSettings and `src/lib/api.ts`: navigation and step-up wiring.
- `tests/claim-scrubber*.test.ts`, `tests/sql/claim_scrubber_policy.sql`, `tools/ci_db_tests.sh`: durable parser, scoring and disposable SQL assertions.
- Backend AGENTS and roadmap: isolation and remaining blockers.

## Security and retention

All new tables have explicit grants and RLS. Owners/members access their practice; coders only assigned practices; admins authorized; sales denied claim-level data. Sensitive raw tables and mutating evaluator RPCs are service-only. Masked reads/exports require verified tenant sessions and are audited; export additionally requires step-up. Authorization numbers use existing PHI encryption and key rotation. Payload hashes bind retry identity. Unique submitted identities prevent duplicate weekly counting. Evaluation snapshots/events cannot be updated. Draft files and cascading claim evidence expire through the existing hourly worker after the configured retention period (default 180 days from receipt); purge is audited.

## Secrets

No new credentials requested. Existing server-only `PHI_KEY`, `PHI_KEY_ID`, optional `PHI_KEYS_PREVIOUS`, and `PHI_SALT` are reused. No keys or raw PHI go to the browser, logs, analytics, AI or exports.

## Verification

- 100 focused Vitest tests passed: scoring, thresholds, deduplication, top reasons, weekly eligibility oracle, draft parsers, file security, connector detection, formula-safe CSV, private-session gates and mocked denial of cross-tenant access for owner/member/coder/admin plus sales exclusion.
- 6 Bun tests passed: historical 837P/835/CSV golden parsing and no client audit execution/private-key references.
- Summit TEST synthetic database: planted MUE + missing diagnosis + missing required auth scored **75**; clean equivalent scored **0**. Atomic correction reevaluated 75→0 at revision 2. Zero score still showed incomplete coverage, not Ready.
- Twenty temporary synthetic 835 lines yielded own-practice exact-modifier history of **50% denied / 20 lines**; different modifiers yielded no history. All temporary drafts, policy, claims and remittances were removed. Immutable audit entries recording synthetic correction/deletion remain by design.
- Anonymous private app service returned 401; raw drafts returned no rows and private RPCs were inaccessible.
- Synthetic browser interception at 390/1024/1440 checked intake, results, correction readback, marked submission and identity-gated masked download with no horizontal overflow. **Not a real authenticated backend UI test.**
- Automatic preview validation reports build OK. No publication requested or performed.

## Open limitations / release blockers

Effective-dated payer enrollment is unavailable; applicable claims remain Not evaluated and cannot be marked Ready. Medicare LCD jurisdiction is unavailable: no unsupported definitive LCD verdict. MUE MAI 1 uses line units; MAI 2/3 patient-day units, MAI 3 is conditional. Unsupported specialty/reference checks are explicit, not Clear. This safe partial coverage means the weekly metric can remain zero until all required evidence is available.

Full owner/member/coder/admin tenant-isolation testing, authentic upload/connector processing through the UI, duplicate submission concurrency, eligible weekly SQL summary, all planted rule families, retention execution and WCAG AA certification remain unverified. The disposable CI SQL assertions were added but could not run here because no isolated CI database is available. Do not describe this as fully release-verified.
