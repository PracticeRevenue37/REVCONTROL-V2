# Enterprise completion — November 9 checkpoint

## Implemented

The existing v1 API now rejects non-GET calls before credential/report access and matches documented resource paths exactly. Extra/empty segments cannot silently read an otherwise valid report or PDF ticket. No API data projection, authorization rule, engine or appearance changed.

Added regression tests for four write methods, six malformed/undocumented paths, expired webhook signatures and changed signed event identities. Existing partner PDF/email and tenant/scoped-key tests also ran.

## Test results

| Local suite        |  Passed | Skipped | Failed |
| ------------------ | ------: | ------: | -----: |
| Vitest             |     616 |       4 |      0 |
| Bun                |       6 |       0 |      0 |
| Python             |       6 |       0 |      0 |
| Node bridge safety |       6 |       0 |      0 |
| Total executed     | **634** |   **4** |  **0** |

Five excluded database golden cases are NOT RUN, outside these totals. Disposable enterprise SQL/isolation/golden checks NOT RUN. Preview build OK.

Actual localhost public requests: anonymous `/api/public/v1/audits` returned **401**; undocumented `/audits/<synthetic-id>/extra` returned **404**. Screenshot inspected. This is public denial verification, not signed-in or real issued-key tenant acceptance.

## Blockers: not launch-certified

- SAML per company selected. Secure setup was opened and declined; no provider configured or federated sign-in tested. Current-session provider identity remains unverified; SSO-only stays unavailable, not enabled.
- Domain ownership/hosting activation and tenant host routing require a real approved partner domain and verified hosting. Saved brand metadata is not proof of active DNS/domain routing. No domain or mail sender changed.
- Webhook subscription/delivery remains unavailable until a DNS-safe relay and dedicated signing-secret encryption/rotation are provided and verified. Signing unit tests do not prove outbound delivery or retries. No unsafe arbitrary-URL fetch added.
- No isolated staging target/credentials/fixtures or disposable Docker backend supplied/verified; two-practice real group rollup, linked-client brand/PDF, genuine scoped key reads and webhook receiver acceptance NOT RUN. No shared Summit fallback or live fixtures created.
- Missing default-OFF enterprise switches/plan enforcement and approved domain/webhook state transitions require complete SQL design, fresh backup, full SQL review and separate go. No migration authored/applied at this checkpoint; no historical migrations replayed.

## Changed files

- `src/backend/fns/enterprise-api.server.ts`
- `tests/enterprise-api.test.ts`
- `tests/enterprise.test.ts`
- `src/backend/AGENTS.md` (exact read-only routing rule)
- `docs/PROJECT_RECORD.md`
- `roadmap.md`
- This document and the archived approved plan.

No UI/page/theme/global CSS/shared-component changes. No engine SQL, audit math, existing RLS, golden fixture changes, new secrets, switches, provider/domain activation or publishing. Existing summary-only group/partner membership remains distinct from patient-level practice authorization.

## Next approvals/prerequisites

Provide an authorized isolated staging target and company SAML setup when ready. Choose/approve actual partner domain hosting and a DNS-safe webhook relay before enabling those services. Database work still needs the house-rule backup/full-SQL/separate-go gate. Keep incomplete capabilities unavailable rather than claiming acceptance.
