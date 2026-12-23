// Stripe billing rules shared by the server and the pricing and billing screens. Holds no secrets.
// Every value sent to Stripe is built here, so the allowlist test can prove what leaves the app.

export const BILLING_EVENT_TYPES = [
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "invoice.paid",
  "invoice.payment_failed",
] as const;
export type BillingEventType = (typeof BILLING_EVENT_TYPES)[number];

export type KeyPolicy =
  | { ok: true; mode: "test" | "live" }
  | {
      ok: false;
      code: "STRIPE_NOT_CONFIGURED" | "STRIPE_KEY_UNSUPPORTED" | "STRIPE_LIVE_KEY_REFUSED";
    };

/**
 * Test keys are always accepted. Live secret keys (sk_live_) are accepted only when the server setting
 * billing.allow_live_keys is true. Restricted and live-restricted keys are never accepted.
 */
export function stripeKeyPolicy(key: string | undefined | null, allowLive: boolean): KeyPolicy {
  const k = (key ?? "").trim();
  if (!k) return { ok: false, code: "STRIPE_NOT_CONFIGURED" };
  if (/^sk_test_[A-Za-z0-9]{8,200}$/.test(k)) return { ok: true, mode: "test" };
  if (/^(sk|rk)_live_[A-Za-z0-9]{8,200}$/.test(k)) {
    return allowLive && k.startsWith("sk_live_")
      ? { ok: true, mode: "live" }
      : { ok: false, code: "STRIPE_LIVE_KEY_REFUSED" };
  }
  return { ok: false, code: "STRIPE_KEY_UNSUPPORTED" };
}

export const isWebhookSecretShape = (s: string | undefined | null) =>
  /^whsec_[A-Za-z0-9_]{8,200}$/.test((s ?? "").trim());

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// A subscription in one of these statuses blocks a new checkout and a second subscription event (one subscription per
// organization). unpaid blocks too: the open invoice must be paid in the portal first. canceled and incomplete_expired
// are ended in Stripe, so a new checkout is allowed.
export const BLOCKING_SUBSCRIPTION_STATUSES = [
  "active",
  "trialing",
  "past_due",
  "incomplete",
  "paused",
  "unpaid",
] as const;
export const isBlockingSubscriptionStatus = (v: unknown): boolean =>
  typeof v === "string" && (BLOCKING_SUBSCRIPTION_STATUSES as readonly string[]).includes(v);

export const isOrgId = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

const fmtCount = (n: number) => n.toLocaleString("en-US");
/** Usage text for the billing page: "2,500 of 5,000 (within limit)"; one number format everywhere on the page. */
export const usageLine = (used: number, limit: number | null, level: string) =>
  limit === null
    ? fmtCount(used)
    : `${fmtCount(used)} of ${fmtCount(limit)} (${level === "limit" ? "limit reached" : level === "warn80" ? "over 80%" : "within limit"})`;
export const isPlanCode = (v: unknown): v is string =>
  typeof v === "string" && /^[a-z][a-z0-9_]{1,30}$/.test(v);

/** Stripe sends whole seconds since the epoch; the database takes ISO-8601 text. */
export function unixToIso(seconds: unknown): string | null {
  if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds <= 0) return null;
  const d = new Date(Math.round(seconds) * 1000);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

// Plain text only: control characters removed and length capped before it leaves the app.
const plain = (s: string, max: number) =>
  s
    .split("")
    .map((c) => (c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127 ? " " : c))
    .join("")
    .trim()
    .slice(0, max);

/** Stripe customer: organization name, billing email and the organization id. Nothing else. */
export function stripeCustomerFields(org: { id: string; name: string }, billingEmail: string) {
  if (!isOrgId(org.id)) throw new Error("INVALID_ORG");
  return {
    name: plain(org.name, 150) || "Practice",
    email: plain(billingEmail, 254).toLowerCase(),
    metadata: { org_id: org.id },
  };
}

/** Subscription Checkout: one subscription price, quantity 1, org and plan identifiers only, no tax calculation. */
export function checkoutFields(p: {
  orgId: string;
  customerId: string;
  priceId: string;
  planCode: string;
  successUrl: string;
  cancelUrl: string;
}) {
  if (!isOrgId(p.orgId) || !isPlanCode(p.planCode)) throw new Error("INVALID_CHECKOUT");
  const meta = { org_id: p.orgId, plan_code: p.planCode };
  return {
    mode: "subscription" as const,
    customer: p.customerId,
    line_items: [{ price: p.priceId, quantity: 1 }],
    client_reference_id: p.orgId,
    metadata: meta,
    subscription_data: { metadata: meta },
    success_url: p.successUrl,
    cancel_url: p.cancelUrl,
    allow_promotion_codes: false,
    automatic_tax: { enabled: false },
  };
}

/** Customer Portal session: the Stripe customer and the return page only. */
export function portalFields(p: { customerId: string; returnUrl: string }) {
  return { customer: p.customerId, return_url: p.returnUrl };
}

/** Every key path the app may send to Stripe. The payload test fails on any other key. */
export const STRIPE_SENT_KEY_PATHS = [
  "name",
  "email",
  "metadata",
  "metadata.org_id",
  "metadata.plan_code",
  "mode",
  "customer",
  "line_items",
  "line_items.price",
  "line_items.quantity",
  "client_reference_id",
  "subscription_data",
  "subscription_data.metadata",
  "subscription_data.metadata.org_id",
  "subscription_data.metadata.plan_code",
  "success_url",
  "cancel_url",
  "allow_promotion_codes",
  "automatic_tax",
  "automatic_tax.enabled",
  "return_url",
] as const;

/** Flattens an object into dotted key paths, arrays shown as the element path. */
export function keyPaths(value: unknown, prefix = ""): string[] {
  if (Array.isArray(value)) return value.flatMap((v) => keyPaths(v, prefix));
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([k, v]) => {
      const path = prefix ? `${prefix}.${k}` : k;
      return [path, ...keyPaths(v, path)];
    });
  }
  return [];
}

type StripeEventLike = {
  id: string;
  type: string;
  created: number;
  data: { object: unknown };
};

/**
 * Maps a verified Stripe event to the payload billing_apply_event reads. Only identifiers, status, price keys,
 * period dates and amounts. Returns null for event types the app does not use.
 */
export function mapStripeEvent(event: StripeEventLike) {
  if (!(BILLING_EVENT_TYPES as readonly string[]).includes(event.type)) return null;
  const obj = (event.data.object ?? {}) as Record<string, unknown>;
  const meta = (x: unknown): Record<string, unknown> =>
    x && typeof x === "object"
      ? ((x as { metadata?: Record<string, unknown> }).metadata ?? {})
      : {};
  const str = (v: unknown) => (typeof v === "string" && v.length > 0 && v.length <= 200 ? v : null);
  const base = {
    event_id: event.id,
    type: event.type,
    created: unixToIso(event.created),
    customer_id: str(obj.customer),
  };

  if (event.type === "checkout.session.completed") {
    const org = str(obj.client_reference_id) ?? str(meta(obj).org_id);
    return {
      ...base,
      org_id: org,
      subscription_id: str(obj.subscription),
      amount_cents: typeof obj.amount_total === "number" ? obj.amount_total : null,
    };
  }

  if (event.type.startsWith("customer.subscription.")) {
    const item = ((obj.items as { data?: unknown[] } | undefined)?.data ?? [])[0] as
      | {
          price?: { id?: string; lookup_key?: string | null };
          current_period_start?: number;
          current_period_end?: number;
        }
      | undefined;
    const status = str(obj.status);
    return {
      ...base,
      org_id: str(meta(obj).org_id),
      subscription_id: str(obj.id),
      price_id: str(item?.price?.id),
      lookup_key: str(item?.price?.lookup_key),
      status,
      period_start: unixToIso(item?.current_period_start ?? obj.current_period_start),
      period_end: unixToIso(item?.current_period_end ?? obj.current_period_end),
      // A cancel is pending when Stripe ends the subscription at period end (cancel_at_period_end) or at a set time
      // (cancel_at). A canceled subscription is never pending. Reactivation clears cancel_at back to null.
      cancel_at_period_end:
        status !== "canceled" &&
        (obj.cancel_at_period_end === true || typeof obj.cancel_at === "number"),
      amount_cents: null,
    };
  }

  // invoice.paid and invoice.payment_failed
  const parent = obj.parent as
    { subscription_details?: { subscription?: unknown; metadata?: unknown } } | undefined;
  const subId = str(obj.subscription) ?? str(parent?.subscription_details?.subscription);
  const amount = event.type === "invoice.paid" ? obj.amount_paid : obj.amount_due;
  return {
    ...base,
    org_id:
      str(
        parent?.subscription_details?.metadata &&
          (parent.subscription_details.metadata as Record<string, unknown>).org_id,
      ) ?? str(meta(obj).org_id),
    subscription_id: subId,
    status: str(obj.status),
    amount_cents: typeof amount === "number" ? amount : null,
  };
}
