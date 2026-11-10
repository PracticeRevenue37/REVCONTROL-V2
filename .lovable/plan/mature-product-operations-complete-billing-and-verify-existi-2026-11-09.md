# Mature product operations — complete billing and verify existing controls

## Confirmed scope

Keep **Free Audit, Essentials and Complete**, as reconfirmed. Monitoring remains part of Complete; Tier 2 uses its existing plan/quarterly limits. Do not replace these with legacy Monitoring and one-off Tier 2 products. Preserve audit-engine SQL, all 13 checks, audit math, existing RLS, golden 130 lines/$861.02, existing design and publication/privacy gates. No recovered-money fees.

## Reuse rather than rebuild

Already present: persisted organization flags and admin controls; `/status` backed by `/api/health` plus admin incidents; versioned published-report history; What's new and Feedback creating existing support tickets. Their genuine staging/database acceptance is incomplete. Stripe checkout, billing portal, invoices and payment-derived entitlements are not implemented.

## 1. Stripe billing

- After plan approval, open built-in Stripe **test** setup. No real charges; live payments require account claim and a separate decision. Keep the billing switch OFF.
- Obtain exact approved USD monthly/annual prices for Essentials and Complete before creating products. Current price labels say Contact us; do not invent amounts. Reuse the earlier monthly/annual billing plan, not standalone Tier 2 billing.
- Owner-only hosted checkout and customer portal; invoices/cards managed by Stripe. Never store card data or send claims, charts or audit amounts to Stripe.
- Grant paid access only from verified, idempotently processed Stripe events—not the success URL or browser-selected plan. Match server-owned price/customer/organization mappings and validate test/live mode.
- Reuse approved seven-day failed-payment grace, Free after expiry, data retention and owner-selected excess-seat inactivity. Preserve fresh-authenticator-protected, reasoned/audited manual overrides and source precedence. No arbitrary member selection or deleting users on downgrade.
- Use bounded queued event processing and existing scheduled maintenance for grace expiry. Handle out-of-order/replayed events and provider failures without double-granting or silently overriding a manual plan.
- Tax handling is confirmed before products are created: this offering combines software and human review; do not assume full-compliance eligibility from a general subscription classification. Apply the supported Stripe handling and disclose any extra fees before activation.

## 2. Feature controls

Retain `feature_flags` and existing admin page, enabled state, stable percentage rollout and organization allow-list. OFF overrides allowlisting; enabled/0% enables only listed practices. Unknown/new feature flags default OFF. Inventory requested new billing paths and ensure server actions/jobs—not just buttons—respect the appropriate switch and plan rules. Do not retroactively change existing active presentation defaults or toggle any row.

## 3. Public status

Reuse the existing page and incident editor. Add tests for flag-off, telemetry failures and safe public fields. Define the public health contract before changing the legacy health endpoint: do not leak private errors or present a failed incident read as verified zero incidents. Preserve existing health consumers and distinguish configuration status from a genuine AI/provider connection test.

## 4. Report versions

Retain immutable snapshots, unique version assignment, change notes/counts and previous-version selector. Test exact add/edit/remove/reorder counts and held/withdrawn versions; verify Free trimming applies to historical payloads and metadata remains safe. Never recompute or overwrite finished totals to create history. Historical current-data actions/exports remain disabled; no unrequested historical PDF feature.

## 5. What's new and feedback

Reuse release notes and atomic support-ticket/message creation. Test authorization, disabled flags, blank/oversized feedback and ticket rollback. No new feedback table, analytics or outbound email.

## Tables and pages

- Reuse `feature_flags`, `status_incidents`, `release_notes`, `reports`, `support_tickets`, `support_messages`, `plan_settings` and `organizations`.
- Proposed additive billing storage: `billing_subscriptions` and server-only `billing_webhook_events`; price/interval identifiers and effective plan-source metadata as needed. Keep provider payloads/card details out of storage. Full exact design/SQL comes before application.
- Pages: existing Pricing, practice Settings, Admin Plans & limits/practice plan controls and Product Operations; existing Status, Report and What's new only where verified gaps require it. No restyling/theme/global CSS/shared-component changes.
- A source review found monthly scheduler selection may still use legacy `monitoring` instead of canonical `complete`. Verify the latest effective definition; if confirmed, propose a separate monitoring-only correction with exact SQL and tests. Never silently bundle it into checkout or engine changes.

## Approval gates

Plan approval is not database approval. Before database work, prepare full proposed SQL/touched objects, request a fresh backup, show SQL and wait for separate go. New tables need explicit grants, deny-by-default role policies and isolation-matrix tests. No existing RLS changes or historical migration replay. Payment setup/product activation requires the secure Stripe setup and approved prices; no payment code before integration is enabled.

## Tests and done criteria

- Full local suites; signature rejection, wrong mode/price/org, replay, out-of-order events, manual override, seven-day grace, data/seat retention, owner-only checkout/portal and billing OFF.
- Disposable CI: all migrations, role isolation, product-operations SQL and unchanged golden engine outputs. No shared Summit fallback.
- Isolated staging: authentic Stripe test checkout upgrades a synthetic practice to **Complete** (which includes Monitoring); portal/invoice reads succeed; failed payment/grace and cancellation follow approved policy.
- Authentic admin enabled/0% flag targets one synthetic practice only; another practice remains locked. Verify server readback and fresh-step-up logging.
- Republish a synthetic report with exactly three changed findings; show Version 2 – 3 findings updated, previous snapshot intact, Free sanitization and withdrawn/held access denied.
- Actual status/incident, release-note and feedback journeys; existing UI at 390/1024/1440 in all themes.

## Blockers and exclusions

Exact prices and Stripe test setup remain missing. Isolated staging/disposable CI and genuine authenticated acceptance are required; no mocks will be called acceptance. No switches enabled, no live payments, no publishing, no new plans or recovered-money charges. Finish by reporting changed files/migrations, test counts, required configuration and all NOT RUN checks.
