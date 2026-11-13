# Separate test-project acceptance suite

## Scope and safety
- Prepare code and instructions only. Do not contact live services, run hosted tests, generate the full 1 GB set here, change database/schema/RLS, or publish.
- No tables added and no application pages changed. Preserve audit SQL, all 13 checks, dollars, Summit golden data, and current worker concurrency.
- Every new or touched execution entry point refuses unless `APP_ENV` is exactly `staging`, before network access or fixture generation. Retain independent known-live target rejection, disposable-project confirmation and explicit app/backend pairing. Verify the separate backend is marked staging before hosted operations; configuration failure stops the suite without fallback.
- Require synthetic fixture provenance, test organizations, private credential files, staging email allowlist and isolated mail capture. No secrets, patient fields, chart text or raw provider errors in results. Prove no CRM delivery through staging evidence, not browser blocking alone.

## 1. Role isolation tests
- Reuse the existing isolation matrix and test-target patterns, without modifying deployed policies.
- Cover owner, member, assigned and unassigned coder, sales, admin and anonymous, plus another practice's owner/member as cross-tenant controls.
- Inventory every patient-data table (including indirectly linked rows) and every admin function/overload. Record explicit read/insert/update/delete and function-access expectations in a reviewed coverage manifest; unknown objects and missing fixtures block acceptance.
- Exercise actual role/session checks with synthetic fixtures, including staff two-step and fresh-proof requirements. Positive authorized controls must succeed; unauthorized probes must fail for authorization, not merely bad arguments, absent rows or constraints.
- Roll back database probes and prevent external dispatch. Reuse the existing disposable negative-control pattern so a deliberately permitted local leak must be detected. Never weaken staging or live policies.
- Save per-role expected/observed results; skipped, informational or missing probes cannot produce an overall pass.

## 2. Synthetic journeys A, B and C
Extend the existing guarded Playwright tooling with real UI actions and persisted readback; no mocked successful responses.

- **A — Free audit:** normal signup and delivered email verification; wizard profile, locations and providers; current BAA signing; generator-produced 835, 837 or charge detail and A/R aging uploads; explicit mapping confirmation; Tier 1 run; published web report; existing password-gated print/PDF path; Book a call through a test-only destination.
- **B — Tier 2:** start from A's published Tier 1 report; request Tier 2; assert the 20-encounter sample; supply generated chart notes or mark unavailable; start chart review; wait for all visits to reach their terminal state; coder QA on every visit; assert published Tier 2 report and persisted QA results.
- **C — Coder:** genuine two-step sign-in; assigned QA queue; split note/finding view and highlighted evidence; Accept, Edit with reason, Reject with reason; prove coder self-sign-off refusal and successful admin second sign-off; check the recorded agreement rate against actual decision counts using the existing formula.
- Assert each journey's emails target only allowlisted test recipients, and no CRM send occurred. Capture fixed outcome codes and numeric counts, not chart contents or credentials.
- Document required AI credentials/vendor approvals and possible test-project AI cost; missing prerequisites are BLOCKED, never simulated success.

## 3. Load and parsing fixtures
- Harden the existing load script for exactly 20 distinct prepared synthetic test practices. Authenticate and verify all prerequisites first, then submit 20 starts concurrently through the existing queue; do not increase worker concurrency. Record submission duration, terminal outcomes and report readiness, with bounded polling and fixed errors.
- Add a streaming CSV generator for a 100,000-claim-line file and a 1 GB dataset, every part at most 50 MB. Define 1 GB as 1,000,000,000 bytes and 50 MB as 50,000,000 bytes (both below the existing 50 MiB upload limit). Preserve valid CSV records/headers, unique synthetic identifiers and a manifest of exact bytes, line counts and hashes; the set may exceed 1 GB only by its final complete record.
- Benchmark the actual existing claim parser, not a substitute CSV reader. Record file bytes, parsed claim-line count, elapsed time and time normalized per 100,000 lines, with bounded sequential processing. Separately label any upload/ingestion measurements; local parser timing is not queue or hosted-load acceptance.

## Technical changes and tests
- Reuse `tools/test-target.ts`, existing role-matrix/CI patterns, `tools/playwright_journeys.py`, `tools/load_test.ts` and the synthetic generator conventions. Keep new standalone tooling outside the application graph and use installed dependencies.
- Add offline tests for strict staging refusal (unset/development/production), live-target and pairing rejection, coverage omissions, unauthorized error classification, exactly 20 submissions, part-size/line-count boundaries and normalized parse timing.
- Run only focused offline tests with network disabled after approval. Hosted role/journey/load execution remains NOT RUN until the separate project is provisioned.
- Save `docs/TEST_PROJECT_RUNBOOK.md` with configuration, private fixtures, commands, execution order, expected evidence, safe cleanup prerequisites and blockers. Update architecture rules and the roadmap.

## Acceptance and limitations
Prepared scripts are not a security or journey pass. Report offline test counts separately from unexecuted staging acceptance. No SQL migration is planned; database test statements are staging-only transactional probes. Any missing privileged fixture/cleanup capability or required schema change is documented and stopped rather than bypassed or implemented on live.