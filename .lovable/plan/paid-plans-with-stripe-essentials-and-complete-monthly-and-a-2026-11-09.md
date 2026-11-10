# Paid plans with Stripe (Essentials and Complete, monthly and annual)

## Outcome

Practices can buy Essentials or Complete monthly or annually through Stripe's own checkout page and manage cards and invoices in Stripe's billing portal. No card details ever reach REVLENS. Everything sits behind a new product switch `billing.stripe_enabled` (default OFF) and uses Stripe test mode until you say otherwise. Audit engine SQL, the 13 checks, audit math, existing RLS and the golden 130 lines / $861.02 stay unchanged.

## Setup (needs your OK first)

- Turn on Lovable's built-in Stripe payments. This creates a Stripe test environment straight away, so no real money moves. Taking real payments later needs you to claim the Stripe account.
- Create four test prices: Essentials monthly and annual, Complete monthly and annual. Amounts are needed from you (see questions).

## Screens

- **Pricing page:** Essentials and Complete cards show real monthly/annual prices with a Monthly / Annual toggle, read from the plan settings table. Buttons: "Choose Essentials" / "Choose Complete" (signed-in practice owner goes to Stripe checkout; visitors go to sign up first). A separate Enterprise card keeps "Talk to us". While the switch is OFF the page looks as it does today.
- **Practice Settings > Plan & billing:** current plan, renewal date, "Manage billing" (opens the Stripe portal). Only the practice owner can buy or manage.
- **Failed-payment banner** (every practice page): "Your last payment didn't go through. Update your card by [date] to keep [plan]." with a "Fix payment" button. After 7 days the practice drops to Free.
- **Admin > Plans & limits:** edit monthly/annual price per plan. Saving creates a new Stripe price (Stripe prices can't be edited) and keeps existing subscribers on their old price until renewal. Fresh authenticator code + reason, logged.
- **Admin > Practices list and practice page:** "Plan source: Stripe / Manual / Test". "Override plan" lets an admin set a plan by hand. It needs a fresh authenticator code and a reason, is logged, and marks the source "Manual" (Stripe webhooks then no longer change that practice's plan until the override is cleared).

## Rules

- Webhooks: `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.payment_failed` (plus `invoice.paid` to clear the grace period). Signature verified first; unsigned or wrong signatures get 400 and change nothing. Each event processed once (event ID stored).
- Upgrade: plan changes the moment the webhook arrives; features unlock at once (existing feature grid).
- Downgrade or grace expiry: plan becomes Free; seats over the new limit become inactive and their sessions end (existing behaviour). No data is deleted.
- Test and staff practices can't be billed; their source stays "Test".
- Stripe receives business details only: practice name, owner email, plan. Never patient data, claims or dollar amounts from audits.

## Technical details

- Tables (one migration, mirrored in supabase-source/migrations with the next number; shown to you before applying):
  - `billing_subscriptions`: org, Stripe customer and subscription IDs, plan, interval, status, current period end, grace_until. Admin read; owner reads own org's row; writes only by server.
  - `billing_webhook_events`: Stripe event ID, type, processed time, result code (no payload kept). Server only.
  - Additive columns: `plan_settings.monthly_cents`, `annual_cents`, Stripe price IDs per interval; `organizations.plan_source` (stripe/manual/test, default manual).
  - Per-role RLS on the new tables; both added to the isolation matrix.
- Server: checkout-session and portal-session server functions (owner only, switch ON only); webhook route under `/api/public/stripe-webhook` with signature check; the daily job drops expired grace periods to Free.
- Price edits and manual overrides reuse the existing fresh-code guard and hash-chained activity log.
- Docs: PROJECT_RECORD.md switch list and AGENTS.md billing rule.

## Tests

- Webhook with a bad or missing signature is rejected and changes nothing.
- The same event delivered twice is applied once.
- Upgrade via webhook unlocks Essentials/Complete features immediately.
- Downgrade or deleted subscription locks features and inactivates seats over the limit.
- Failed payment starts the 7-day grace period; after it, the practice is Free; a paid invoice clears it.
- Manual override wins over webhooks and is logged.
- Switch OFF: checkout and portal are refused; pricing page shows no buy buttons.
- Isolation matrix covers both new tables; golden 130 / $861.02 still passes (GitHub checks).

## Questions

1. Prices: monthly and annual amounts (USD) for Essentials and Complete?
2. Free trial: none, or a number of days?
3. OK to turn on Lovable's built-in Stripe payments (test mode) when you say "go"?
