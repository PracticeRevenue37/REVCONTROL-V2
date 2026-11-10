# Monthly monitoring acceptance — 9 November 2026

## Confirmed scope

Fiza selected the existing Free Audit / Essentials / Complete plans; monitoring remains Complete. Real uploads were read as OFF. No app behavior, database, schedule, switches or publication changed in this task.

The managed `monitoring-monthly` schedule is active: `0 6 3 * *`, target `/api/public/jobs/monitoring-monthly`, body `{"kind":"monthly"}`. It runs monthly on the 3rd at 06:00 UTC, with managed delivery spread of about 30 seconds. No duplicate schedule created.

## Prerequisite implementation

- `tools/generate_monitoring_months.py` derives two separate synthetic CSV months from `tools/generate_synthetic_data.py` output. It has no database/network calls and does not modify the golden generator or original outputs.
- `tests/monitoring-months-fixture.test.ts` verifies fixture counts, dates, unique keys and unchanged original output. This is **fixture verification**, not parser/SQL/queue/chart acceptance.

| Expected result                   | August 2026 | September 2026 |
| --------------------------------- | ----------: | -------------: |
| Claim lines                       |          40 |             40 |
| Denied lines                      |           1 |              7 |
| Denial rate                       |        2.5% |          17.5% |
| CARC 197 / CPT 99213 denial lines |           0 |              6 |

Expected alert: fictional payer SYNTH Spike Health; +15 percentage points; target-rule high severity; driver CARC 197, six lines, zero in prior month, CPT 99213; existing authorization-check suggested action. No SQL-generated alert is claimed. Two months do not establish six-month standard-deviation acceptance.

## Implementation still pending database approval

Source monitoring tick selects legacy `monitoring`; later plan rules support Complete, but no later tick replacement was located. Fix eligibility without replacing plan semantics. Source tick detects before underpayment engine results exist; verify current effective definitions and add post-engine monitoring detection before review. Practice score is charted from published reports but absent from stored monitoring metric/detection types. Preserve existing scoring and publication gates.

These changes require complete proposed monitoring-only SQL, a fresh backup and separate go. No SQL has been applied or declared ready. Existing engine SQL/math/13 checks, RLS, Summit golden data and styling remain locked. Newly added service behavior must remain behind a default-OFF switch.

## Test results

Initial unfiltered Vitest command incorrectly collected three Bun-only test files and reported three import failures. Corrected to the repository CI's runner separation; no source changes to make tests pass.

| Suite                                        |  Passed | Skipped | Failed |
| -------------------------------------------- | ------: | ------: | -----: |
| Vitest (101 files)                           |     600 |       4 |      0 |
| Bun parsers/client guard/golden declarations |       6 |       5 |      0 |
| Python staging safety                        |       6 |       0 |      0 |
| Standalone Node bridge safety                |       6 |       0 |      0 |
| Total corrected suites                       | **618** |   **9** |  **0** |

Docker/Podman and TEST_DATABASE_URL, TEST_SUPABASE_URL, STAGING_BASE_URL are unavailable. Disposable SQL/golden/isolation, actual monthly queue/delivery, score alerts and signed-in chart acceptance **NOT RUN**. No shared-backend or Summit fixture substitution.

## Files touched in this task

- `tools/generate_monitoring_months.py`
- `tests/monitoring-months-fixture.test.ts`
- `docs/MONTHLY_MONITORING_ACCEPTANCE.md`
- `roadmap.md`
- Approved plan and requirement memory (no application source)

Migrations: none. Secrets needed for local fixture: none. Staging acceptance requires the isolated environment and authentic test/admin sessions; existing email/Zoho services stay untouched.

AGENTS.md was not changed: its existing protected rules exhaust the size budget. Preview build telemetry: OK at 12:10:46 UTC. No theme/global CSS/shared UI files changed.
