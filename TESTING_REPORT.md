# Security testing report

Generated 2026-10-13T11:03:05.065Z. Synthetic-only. No production execution or fallback.

PASS means an executed assertion, not an inferred security guarantee. BLOCKED is not PASS.

| Test | Result | Evidence / blocker |
|---|---|---|
| Production target refusal (7 cases) | PASS | Process exit 0; inspect locally, output not retained in report. |
| Synthetic email privacy (12 templates) and log guards | FAIL | Process exit 1; inspect locally, output not retained in report. |
| File inspection (11), disclosure (5), auth policy (6), admin gate (4) | PASS | Process exit 0; inspect locally, output not retained in report. |
| 835 / 837P / CSV parser regressions | PASS | Process exit 0; inspect locally, output not retained in report. |
| Golden engine staged script | BLOCKED | Separate TEST_SUPABASE_URL / TEST_SUPABASE_SERVICE_KEY absent or unsafe; no backend contacted. |
| Existing transactional RLS SQL script | BLOCKED | Separate TEST_SUPABASE_URL / TEST_SUPABASE_SERVICE_KEY absent or unsafe; no backend contacted. |
| Every-table tenant read/write matrix | BLOCKED | Separate TEST_SUPABASE_URL / TEST_SUPABASE_SERVICE_KEY absent or unsafe; no backend contacted. |
| 20-concurrent audit load test | BLOCKED | Separate TEST_SUPABASE_URL / TEST_SUPABASE_SERVICE_KEY absent or unsafe; no backend contacted. |
| IDOR: report / upload / signed URL / support thread | BLOCKED | Separate TEST_SUPABASE_URL / TEST_SUPABASE_SERVICE_KEY absent or unsafe; no backend contacted. |
| BAA: UI / server / storage | BLOCKED | Separate TEST_SUPABASE_URL / TEST_SUPABASE_SERVICE_KEY absent or unsafe; no backend contacted. |
| Sensitive-action step-up | BLOCKED | Separate TEST_SUPABASE_URL / TEST_SUPABASE_SERVICE_KEY absent or unsafe; no backend contacted. |
| Persistent rate limits and 30-minute lockout | BLOCKED | Separate TEST_SUPABASE_URL / TEST_SUPABASE_SERVICE_KEY absent or unsafe; no backend contacted. |
| Internal-role MFA through real endpoints | BLOCKED | Separate TEST_SUPABASE_URL / TEST_SUPABASE_SERVICE_KEY absent or unsafe; no backend contacted. |
| Provider email verification and complete logs/errors PHI scan | BLOCKED | Separate TEST_SUPABASE_URL / TEST_SUPABASE_SERVICE_KEY absent or unsafe; no backend contacted. |

## Observed failure
The adversarial BAA email test inserts a generated synthetic patient name into signer metadata. The renderer copies signer metadata into the body and the known-name detector flags it. This is a rendering/privacy failure, not evidence that a real patient email was sent. Application code is deliberately unchanged.

## Coverage limits
- Local policy tests do not prove hosted rate limiting, lockout duration, MFA or step-up.
- Every-table SQL deliberately fails for missing B-tenant fixtures; zero rows are not accepted as proof. Shared/reference and service-only tables need explicit permissions review.
- IDOR tests require successful B-owner read controls before A-owner denial.
- UI-before-BAA, expired step-up, persistent limiter boundaries and log/error capture require further isolated-app fixtures; these are not certified by the current harness.
- Existing golden/load scripts can run longer than ten minutes; this runner records timeout as FAIL rather than asserting completion. Run long stages separately with the same target guards.

## Run
See tests/integration/README.md. No secrets or PHI retained in this report.

## Playwright journeys and Accessibility Review (axe)

| Check | Desktop 1280px | Mobile 390px | Result detail |
|---|---|---|---|
| Owner signup → actual email verification → onboarding → BAA → synthetic EDI → audit → masked print PDF with step-up → support | BLOCKED | BLOCKED | Separate test project, paired test app, role fixtures and captured test email inbox required; no production execution. |
| Member upload deletion denied in UI and server | BLOCKED | BLOCKED | Separate test project, paired test app, role fixtures and captured test email inbox required; no production execution. |
| Coder accept/edit/reject and Tier 2 release lock | BLOCKED | BLOCKED | Separate test project, paired test app, role fixtures and captured test email inbox required; no production execution. |
| Admin support reply round-trip and security center | BLOCKED | BLOCKED | Separate test project, paired test app, role fixtures and captured test email inbox required; no production execution. |
| Admin exclusion review release block | BLOCKED | BLOCKED | Separate test project, paired test app, role fixtures and captured test email inbox required; no production execution. |
| Sales organizations with no synthetic PHI | BLOCKED | BLOCKED | Separate test project, paired test app, role fixtures and captured test email inbox required; no production execution. |
| Axe main public/practice/admin pages | BLOCKED | BLOCKED | Separate test project, paired test app, role fixtures and captured test email inbox required; no production execution. |

Accessibility severity counts are unmeasured, not zero. No accessibility fixes applied without executed findings.

### Accessibility Review: code findings (not executed axe results)

**Critical count: 1 observed in reviewed code**, not a whole-project count.

| Severity | File / component | Finding and impact |
|---|---|---|
| Critical | src/pages/admin/QaReview.tsx / finding selection | Clickable div lacks focus/role/keyboard activation; keyboard-only users cannot directly select arbitrary findings. |
| Warning | src/pages/admin/QaReview.tsx / review wrapper | 960px minimum width can overflow 390px. |
| Warning | src/components/upload/UploadCenter.tsx / report type | Label is not associated with select; screen readers cannot identify the control reliably. |
| Warning | src/pages/admin/QaQueue.tsx / practice filter | Select lacks an accessible label. |

Python syntax and seven production-refusal tests PASS. No application changes made; fixes should start with the critical keyboard issue. Axe on the separate project remains BLOCKED. Fixture/run instructions: tests/integration/PLAYWRIGHT.md.
