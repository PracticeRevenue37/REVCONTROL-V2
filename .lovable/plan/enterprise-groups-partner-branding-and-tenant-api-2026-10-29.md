# Enterprise groups, partner branding and tenant API

## Confirmed scope

- SAML per company; reuse existing user profiles.
- Group and partner administrators see **published financial summaries only**, never patient-level records. Practice permissions stay unchanged.
- Preserve audit engine SQL, audit math, existing review/publication gates, MFA/session safeguards and UControl Billing legal attribution.
- No publishing in this request.

## What to build

### 1. Company single sign-on

- Add organization-managed SAML configuration and a company sign-in option using Auth SSO, not a custom federation implementation.
- Bind an organization to its configured provider; membership must already authorize access. A matching email domain alone never grants membership.
- Add optional **SSO only**, enabled only after provider verification and a successful authorized test login. Enforce the permitted identity at server/session and database access boundaries, including direct calls, rather than hiding password buttons.
- Preserve existing MFA, session expiry, revocation and sensitive-action checks. Provide an audited staff recovery procedure without an ordinary-user bypass.
- SAML setup was skipped, so actual provider configuration and end-to-end SSO remain blocked until company metadata/domain details are supplied through the secure setup form. Per-company OIDC is not part of this increment: the managed project supports one shared OIDC provider.

### 2. Groups and delegated partner administration

- Add parent-group, child-practice/location relationships and explicit group/partner memberships separate from user-editable profile data. Prevent cycles and unauthorized client reassignment.
- Group dashboard shows SQL rollups of published report/recovery summaries, child-practice navigation and TEST badges; exclude test practices by default.
- Partner admins manage their own client links and branding only. Membership grants/revocations, client moves, SSO policy changes and branding/domain changes require the existing step-up safeguards and audit logging.
- Keep current practice ownership and staff assignments intact. Do **not** widen the broad `is_member`/PHI helpers to make group dashboards work.
- Update RLS and narrow aggregate functions so revoked membership, another group and another partner are denied. Include policies/tests for all existing roles plus delegated memberships.

### 3. Partner white-label

- Add partner name, approved logo asset, constrained accessible brand colors and verified custom domain, with REVLENS fallback.
- Apply the resolved tenant brand to the client portal, shared email layout and shared web/PDF report presentation. Preserve legal/company attribution and all report figures.
- Resolve branding from verified client/partner relationships; a host name never authorizes data access. Only verified domains may be activated or used in email links.
- Reuse existing email and PDF renderers; sanitize text, constrain assets, prevent arbitrary CSS/HTML, maintain readable print colors and WCAG contrast.
- Custom-domain DNS/hosting and sender-domain verification require the partner’s domain access; unavailable configuration stays explicitly inactive. Branding does not fabricate a verified email sender.

### 4. Read-only API v1 and webhooks

- Separate external API under `/api/public/v1/`; authenticate every private handler independently with an organization-bound API key.
- Keys are cryptographically random, displayed once to the authorized owner in the app, stored only as hashes, explicitly scoped, expiring/revocable/rotatable, and rate-limited persistently. Rotation invalidates the old credential atomically. Never put credentials or hashes in logs, chat or test reports.
- Provide paginated audits and findings summaries with explicit safe-field projections, published/unheld reports only, and no PHI. Caller-supplied organization/report IDs cannot widen the key’s tenant scope.
- PDF access uses a short-lived link to an **aggregate-only branded PDF**, never a link to the patient-level report or raw private storage. Use a narrow report scope, maximum five-minute expiry, audited issuance/download and no shared caching.
- Webhooks: `report.published`, `appeal.updated`, `sync.failed`. Emit IDs/event metadata only after committed changes, with stable event IDs and a durable outbox. No PHI, claim references, amounts or filenames.
- Use a proven Standard Webhooks signing library, timestamped signatures and encrypted per-subscription signing material; expose the partner’s secret only through the authorized setup flow. Retry with bounded backoff, delivery locks, timeouts and fixed-code failure logs; at-least-once delivery and consumer deduplication documented.
- Restrict destinations to explicitly approved HTTPS hosts and reject private/internal targets and redirects. Verify the available delivery mechanism can resist DNS rebinding; otherwise leave delivery disabled rather than claim an unsafe URL filter is sufficient.

### 5. API documentation

- One OpenAPI source defines endpoints, scopes, schemas, pagination, errors, rate limits, PDF expiry and webhook signatures/retries.
- Add a public API documentation page rendered from that file, with synthetic examples, no real credentials and no in-page secret persistence.
- Give each new content page a distinct REVLENS title/description and social metadata.

## Technical implementation

- Reuse `src/lib/router-compat.tsx` page wrappers, existing portal/admin layouts, shared session/step-up guards, email templates and typed report/print adapters.
- Use additive numbered migrations, each applied exactly once as complete SQL and mirrored in `supabase-source/migrations/` in sequence. Every new public table gets explicit grants and RLS before application code uses it. No audit-engine function changes.
- Keep summary authorization distinct from PHI authorization. New API-key/outbox/SSO internals have no anonymous table access; privileged handlers load server clients only after verifying their credential and scope.
- Record structural decisions in `AGENTS.md`, implementation and exact migration SQL in `docs/ENTERPRISE.md`, and maintain the task roadmap.

## Verification and acceptance

- Synthetic two-practice group: verify SQL rollups equal its two published summaries; unpublished/held months and other tenants are absent. Verify revoke/read denial and no patient-level access for group/partner admins.
- Synthetic partner: save/read back branding and inspect an actual generated client PDF for partner name/logo/colors, unchanged figures and retained legal attribution.
- API keys: own-organization success; other organization/report denial; scope, expiry, rotation, revocation, pagination and rate-limit tests. PDF links expire and cannot reveal PHI.
- Webhooks: publication gate, event privacy, signature validation, retry/idempotency and destination rejection tests using controlled synthetic receivers.
- SSO: provider binding, wrong-provider/non-SSO denial when SSO-only is on, existing MFA/session checks and recovery behavior. Do not enable SSO-only without a real successful federated login.
- RLS tests run against a disposable database. Without one, live synthetic work is confined to the authorized Summit TEST boundary; creating a second live practice/group test boundary needs explicit authorization. Local fixtures can test presentation, but are not proof of live RLS.
- Check populated screens at 390/1024/1440, keyboard operation and automated accessibility; run focused existing regressions and inspect build signals.
- Clean up synthetic rows/assets/subscriptions; immutable audit entries remain by design. List every live migration, files, SQL, secrets, test results and blockers. Never label mocked authentication or unavailable provider/DNS tests as passed.

## External blockers

- Company SAML provider setup and an authorized federated test account.
- Partner logo/colors/domain and DNS/sender verification for real white-label deployment; synthetic branding used for acceptance fixtures meanwhile.
- Disposable database or explicit authorization for a second synthetic live practice; authentic group/partner sessions.
- Safe outbound webhook delivery capability and encrypted signing-secret configuration.
