# Enterprise groups and reseller partners — complete existing capabilities

## Scope and access boundaries

Reuse the existing enterprise framework instead of creating another one. Group and partner administrators see only authorized child practices' **published financial summaries**, not patient-level charts, claims or raw findings. Child practices retain their existing access. Keep audit-engine SQL, all 13 checks, audit math, existing RLS, golden fixtures and the REVLENS design unchanged.

Company sign-on uses **SAML per company**, as selected. The platform's one shared OIDC provider is not a per-company alternative.

## Existing functionality to retain

- Separate group/partner accounts, memberships and child-practice links; published-only rollup dashboard.
- Partner name/logo/colors through existing portal, email and report renderers, retaining UControl Billing legal identity.
- Hashed organization API credentials with scopes, expiry, rotation/revocation; published-summary endpoints and short-lived aggregate PDF links.
- OpenAPI source and `/api-docs` page.
- Durable webhook event/delivery records and signing helpers.

These are partial implementations, not evidence that real SSO, domains, webhook delivery or staging tenant isolation have passed.

## Build only the gaps after go

1. **Company SAML and SSO-only:** reuse current profiles and provider binding. Configure a company IdP through the secure SAML setup only after approval. Verify the actual session's provider and organization on the server; an email domain, linked identity or browser flag is not proof. Enable the optional SSO-only control only when supported trusted provider provenance and existing session/MFA checks can enforce it without locking administrators out. Otherwise leave unavailable with a clear reason; do not bypass the existing safe-off guard.
2. **Groups and partners:** reuse separate enterprise membership/link tables and published-summary RPCs. Verify two linked practices roll up exactly once and revocation/cross-group/cross-partner access fails. Locations remain within their practice; do not manufacture location-level financial breakdowns from practice totals. Extend isolation tests rather than widening existing practice/PHI policies.
3. **White-label and domains:** reuse existing tenant brand fields/renderers without modifying theme files or shared UI. Complete server-verified domain ownership/hosting activation with audit logging; never trust a browser-supplied verified flag or arbitrary Host header. Verify brand continuity in portal, branded email and PDF. Existing authenticated organization-to-partner relation resolves branding. Domain hosting and mail sender verification are separate; do not claim either is active merely because a brand is saved.
4. **Read-only v1 API:** retain explicit safe summary projections, key scopes/tenant binding, atomic audited rotation, expiry, rate limits and no-store responses. Test revoked/expired/wrong-scope/foreign-org keys, unpublished/held reports and PDF capability expiry/revocation. Never expose raw report payloads, patient text or key hashes. PDF is a published-summary PDF, not a patient-level report.
5. **Webhooks:** complete subscription setup and bounded queued delivery only with a DNS-safe outbound relay/network boundary. Validate HTTPS destinations, prevent private-network/DNS-rebinding/redirect access, use encrypted signing secrets, sign timestamp/event ID/exact body, and reuse durable leases/backoff. Deliver only the three approved event types with identifiers/status metadata, never chart text, free-text notes or dollars. No direct arbitrary tenant URL fetch as a shortcut. Leave unavailable if safe relay hosting/configuration is missing.
6. **Documentation and controls:** keep OpenAPI and the generated documentation in sync with actual available endpoints/events and error responses. Add only missing Product switches, all default OFF, and respect existing plan/Unlock controls. No switch activation or publishing.

## Tables, pages and approval gate

Reuse `enterprise_accounts`, `enterprise_memberships`, `enterprise_clients`, `partner_brands`, `organization_sso`, `organization_api_keys`, `enterprise_pdf_links`, `enterprise_webhooks`, `enterprise_webhook_events` and `enterprise_webhook_deliveries`.

Expected touched pages/services: existing practice/admin Enterprise pages, company sign-in controls, enterprise API/webhook services, shared brand/email/report consumers **only if a verified missing behavior requires an additive change**, OpenAPI and API Docs. No restyling, new design tokens or global/shared-component changes.

Before any database change: prepare complete proposed SQL and touched objects; request a fresh backup, show SQL, and wait for separate go. Do not replay historical migrations. New objects require explicit grants, deny-by-default policies and role-isolation coverage. Existing RLS remains locked; any necessary change conflicting with that lock stops for a separate decision. Authentication/provider configuration and external hosting/domain actions also wait for explicit approval.

## Acceptance and evidence

- Disposable CI: all migrations, enterprise access SQL, full role-isolation matrix and unchanged golden engine outputs, including 130 lines/$861.02.
- Isolated staging: two synthetic practices in one group show exact predeclared rollup values; unrelated group/partner cannot read either; revoked member loses access. No Summit fixture changes or live fallback.
- Partner PDF: actual linked synthetic client report includes approved partner name/logo, retains legal attribution and stored figures, contains no patient fields. Check portal/email branding separately.
- API: real issued staging key reads only its organization; wrong scope/cross-org/revoked/expired key and stale PDF ticket fail. Check atomic key/audit failure rollback and secret non-disclosure.
- SAML: authentic company sign-in, wrong-provider session refusal and SSO-only local-login refusal, session expiry and MFA behavior. No synthetic session interception claimed as real SSO acceptance.
- Webhooks: controlled receiver verifies signature, tampering rejection, replay handling and retry after controlled failure; duplicate worker claims cannot double-process; blocked destination tests.
- Full local suites and existing UI at 390/1024/1440 in all themes. Report actual vs mocked acceptance separately.

## Blockers and exclusions

No per-company OIDC, no automatic membership by domain, no patient-level group permissions, no email-sender replacement, no new billing plan and no redesign. Genuine SAML provider configuration, verified domain/hosting, a DNS-safe delivery relay, isolated staging and GitHub CI access are required for full acceptance. Missing prerequisites stay OFF/unavailable and are reported, not substituted with shared production tests.

Deliver changed-file and migration inventory, test counts and all unresolved blockers. Do not enable switches or publish.
