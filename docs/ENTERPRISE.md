# REVLENS enterprise implementation — 29 October 2026

## Status

Partial implementation, not enterprise-launch certified and not published.

Implemented:

- Group/partner accounts and explicit separate memberships; one group and one partner per child practice, with an optional existing location label. Groups are separate account records, not a recursive practice tree, so hierarchy cycles cannot be created. Multiple locations continue to belong to their practice; this increment does not allocate practice report figures to individual locations.
- Published-only SQL group rollups, TEST exclusion by default, staff membership assignment/revocation and client linking behind fresh step-up/audit. Existing practice membership/PHI helpers and every audit engine remain unchanged.
- Partner PNG/name/colors with primary-header contrast validation; portal accents and branding, shared email header/plain text, RCM web/print rendering and external aggregate PDF. Legal UControl Billing identity remains. Sender identity is not replaced or claimed verified.
- Organization API credential lifecycle: 256-bit random keys displayed once in the authorized app, SHA-256 storage only, explicit scopes, 1–365-day expiry, atomic rotation and audited atomic revoke. Key display clears on organization change, dismiss, unmount and after one minute.
- Read-only `/api/public/v1/` endpoints, published/unheld gates, safe explicit numeric projection, fixed engine/severity counts, persistent rate limits (60/minute; PDF 30/minute), no-store responses and five-minute PDF capabilities. Capability request paths are redacted from application logs. Host telemetry beyond app control is not certified to redact URLs.
- OpenAPI JSON source `src/data/enterprise-openapi.json`, `/api-docs` and public `/api/public/v1/openapi`.
- Company SAML sign-in option and staff binding of already configured providers. Membership is never inferred from an email domain.
- Durable transaction-triggered webhook events/deliveries, bounded claim leases, privacy-only payload/signing utilities. **Delivery and subscription setup remain unavailable**, not working webhooks.

## Explicit blockers and safe-off behavior

1. SAML setup form was skipped. No company IdP configuration or federated login was tested. Existing account/profile membership behavior after SAML needs a real authorized federated session; this increment does not claim JIT provisioning into an existing practice.
2. `amr.method = sso/saml` establishes SAML was used but does not establish which provider authenticated the current session. No trusted per-provider current-session claim is available here. A database trigger rejects **SSO only** even for privileged writes; do not enable it by substituting linked identity presence or editable metadata. Requires supported verified provider provenance and end-to-end session/MFA/RLS checks.
3. Per-company OIDC was not built: the managed project supports one shared OIDC provider; user selected SAML per company.
4. Partner custom-domain fields remain unverified/inactive. Activation needs DNS/hosting verification and a safe audited activation service; no verification shortcut is implemented. No partner domain or email sender was activated.
5. Arbitrary tenant webhook destinations cannot safely be sent through ordinary worker fetch with a mere hostname/IP regex. DNS-safe outbound relay, dedicated signing-secret encryption/rotation and controlled test receiver are unavailable. The worker returns `DNS_SAFE_DELIVERY_NOT_CONFIGURED`; no cron or subscription activation was enabled. No claim that signed retries are working.
6. Disposable database/GitHub CI and authentic group/partner sessions are unavailable. Existing Summit TEST permission does not authorize creating a second live practice. No live fixture/group/user/key/PDF ticket/subscription was created; browser interception and local tests used synthetic fixtures only.

## Live migrations applied once

| Applied Drizzle migration                | Numbered source mirror / exact SQL                                  |
| ---------------------------------------- | ------------------------------------------------------------------- |
| `0072_enterprise_groups_partner_api.sql` | `supabase-source/migrations/0074_enterprise_groups_partner_api.sql` |
| `0073_enterprise_safe_summaries_sso.sql` | `supabase-source/migrations/0075_enterprise_safe_summaries_sso.sql` |
| `0074_enterprise_api_integrity.sql`      | `supabase-source/migrations/0076_enterprise_api_integrity.sql`      |

The source copies contain the **exact SQL applied**; do not run them again on the current live database. New tables have RLS and explicit grants; historical default authenticated write grants were revoked. Key/ticket/signing/outbox tables have no browser or anonymous SELECT grants. Staff/owner/delegate privileges are explicit RPC checks; practice_member/coder/sales do not implicitly acquire enterprise admin rights. Existing profiles were reused, with enterprise roles only in the separate membership table.

Live read-only catalog verification confirmed all ten new tables have RLS, authenticated API-key SELECT is false, SSO-only guard exists, and original `is_member`/`security_session_valid` definitions remain intact. No engine function was changed.

## Files

- Schema and types: three migration files and three source mirrors above; generated `src/integrations/supabase/types.ts` refreshed by migration tool.
- Server: `src/backend/fns/enterprise.server.ts`, `enterprise-api.server.ts`, `enterprise-webhooks.server.ts`; existing `registry.server.ts`, `_shared/security.server.ts`, `send-email.server.ts`.
- Routes: `src/routes/app.enterprise.tsx`, `admin.enterprise.tsx`, `_public.api-docs.tsx`, `api/public/v1/$.ts`, `api/public/v1/openapi.ts`.
- UI: `src/pages/portal/Enterprise.tsx`, `src/pages/public/ApiDocs.tsx`, `src/components/enterprise/PortalBrand.tsx`; existing Brand, PortalLayout, AdminLayout, Login, portal Report, RcmReport/RcmPrintCopy and shared styles.
- Shared: `src/lib/enterprise.ts`, `enterprise-pdf.ts`, `request-log-path.ts`; existing `api.ts`, `email-templates.ts`, `src/start.ts`.
- Contract/tests: OpenAPI JSON; `tests/enterprise.test.ts`, `enterprise-api.test.ts`, `tests/sql/enterprise_access.sql`, updated BAA mock and `tools/ci_db_tests.sh`; AGENTS/roadmap/package/bun.lock.

## Secrets

No secrets added, exposed or rotated. Existing auth/email configuration is reused. SAML credentials/metadata belong in the secure provider setup. Dedicated webhook encryption/relay configuration will be requested only when the safe delivery service is ready; no placeholder keys were added. API key values are delivered only once to the authorized app user, not chat, logs or committed files.

## Verification

- Focused local suite: **76 tests passed across 11 files**; enterprise tenant/scopes/revocation/expiry, PDF path log redaction, safe branding, email escaping/privacy, Standard Webhooks signature rejection, API own-report read/cross-tenant denial/rate limiting, aggregate PDF extraction; existing auth, contracts, coder access, BAA, email and readers regressions. Latest preview build signal: build OK.
- Synthetic Playwright at **390/1024/1440**: two child practices show $300 published opportunity/$30 period underpayments/$12 recovery; TEST badges and default exclusion; partner brand save/readback, key create/dismiss/revoke through identity-verification dialog. No horizontal overflow or captured page errors. **Session/data services intercepted; not live RLS/auth certification.** Screenshots inspected.
- Public docs rendered at 390px without overflow; real anonymous local API GET rejected with 401.
- Local PDF generated and extracted: partner name/legal identity, $861.02 and $2,162.47 retained; injected patient field absent. A real partner logo/domain and signed-in PDF generation remain unverified.
- Disposable SQL tests added to CI: all five roles, two-practice rollup, test exclusion, raw child-org RLS denial, revoked/cross-group access, unpublished/cross-tenant report denial, secret grants, safe-off SSO. **Not run: Docker/disposable DB unavailable.**
- Full WCAG/manual checks, live SSO/MFA, real email inbox, key creation/rotation with audit-failure rollback, webhook retries and verified-domain checks remain blocked/unverified.

## Security review interpretation

Fixed actual gaps found during review: atomic revoke/no nonexistent-success path, ticket key/report/org matching and expiry trigger, fixed engine labels (no free-text engine leakage), and PDF capability path log redaction. Rotation function statements run in one PostgreSQL RPC transaction; an exception rolls back revocation/insertion/audit together. Engine/severity **counts**, business practice names and location labels are intentionally approved summary UI fields, not raw findings/PHI; partner/group admins may issue summary-only credentials for their already linked clients per approved delegated management scope.
