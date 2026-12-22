import { describe, expect, it } from "vitest";
import {
  BILLING_EVENT_TYPES,
  checkoutFields,
  isOrgId,
  isWebhookSecretShape,
  keyPaths,
  mapStripeEvent,
  portalFields,
  STRIPE_SENT_KEY_PATHS,
  stripeCustomerFields,
  stripeKeyPolicy,
  unixToIso,
} from "@/lib/billing";

const ORG = "11111111-1111-4111-8111-111111111111";

describe("stripeKeyPolicy", () => {
  it("accepts test secret keys", () => {
    expect(stripeKeyPolicy("sk_test_synthetic", false)).toMatchObject({ ok: true, mode: "test" });
  });

  it("refuses live secret keys unless the explicit setting is on", () => {
    expect(stripeKeyPolicy("sk_live_synthetic", false)).toMatchObject({
      ok: false,
      code: "STRIPE_LIVE_KEY_REFUSED",
    });
    expect(stripeKeyPolicy("sk_live_synthetic", true)).toMatchObject({ ok: true, mode: "live" });
  });

  it("never accepts restricted live keys, even with the setting on", () => {
    expect(stripeKeyPolicy("rk_live_synthetic", true)).toMatchObject({
      ok: false,
      code: "STRIPE_LIVE_KEY_REFUSED",
    });
  });

  it("reports a missing key and an unknown key shape", () => {
    expect(stripeKeyPolicy("", false)).toMatchObject({ ok: false, code: "STRIPE_NOT_CONFIGURED" });
    expect(stripeKeyPolicy(undefined, false)).toMatchObject({
      ok: false,
      code: "STRIPE_NOT_CONFIGURED",
    });
    expect(stripeKeyPolicy("pk_test_synthetic", false)).toMatchObject({
      ok: false,
      code: "STRIPE_KEY_UNSUPPORTED",
    });
  });
});

describe("shape helpers", () => {
  it("accepts only whsec_ webhook secrets", () => {
    expect(isWebhookSecretShape("whsec_synthetic")).toBe(true);
    expect(isWebhookSecretShape("sk_test_synthetic")).toBe(false);
    expect(isWebhookSecretShape("")).toBe(false);
  });

  it("accepts only uuid organization ids", () => {
    expect(isOrgId(ORG)).toBe(true);
    expect(isOrgId("not-a-uuid")).toBe(false);
  });

  it("converts Stripe unix seconds to ISO and rejects junk", () => {
    expect(unixToIso(1_700_000_000)).toBe(new Date(1_700_000_000 * 1000).toISOString());
    expect(unixToIso("soon")).toBeNull();
  });

  it("lists exactly the six billing events", () => {
    expect([...BILLING_EVENT_TYPES].sort()).toEqual(
      [
        "checkout.session.completed",
        "customer.subscription.created",
        "customer.subscription.deleted",
        "customer.subscription.updated",
        "invoice.payment_failed",
        "invoice.paid",
      ].sort(),
    );
  });
});

describe("outbound payload (what is sent to Stripe)", () => {
  const customer = stripeCustomerFields({ id: ORG, name: "Synthetic Practice" }, "billing@example.test");
  const checkout = checkoutFields({
    orgId: ORG,
    customerId: "cus_synthetic",
    priceId: "price_synthetic",
    planCode: "starter",
    successUrl: "https://revcontrolai.com/app/billing?checkout=success",
    cancelUrl: "https://revcontrolai.com/app/billing?checkout=cancel",
  });
  const portal = portalFields({
    customerId: "cus_synthetic",
    returnUrl: "https://revcontrolai.com/app/billing",
  });

  it("sends only allowlisted key paths", () => {
    for (const payload of [customer, checkout, portal]) {
      for (const path of keyPaths(payload)) {
        expect(STRIPE_SENT_KEY_PATHS, path).toContain(path);
      }
    }
  });

  it("carries no clinical or claim-shaped fields", () => {
    const all = [...keyPaths(customer), ...keyPaths(checkout), ...keyPaths(portal)].join(" ");
    expect(all).not.toMatch(/npi|tin|claim|patient|dob|phi|address|phone|staff|provider/i);
  });

  it("creates a monthly subscription checkout with tax and promo codes off", () => {
    expect(checkout).toMatchObject({
      mode: "subscription",
      customer: "cus_synthetic",
      client_reference_id: ORG,
      automatic_tax: { enabled: false },
      allow_promotion_codes: false,
    });
    expect(checkout.line_items).toEqual([{ price: "price_synthetic", quantity: 1 }]);
  });

  it("sends the organization name, billing email and org id to the customer", () => {
    expect(customer).toEqual({
      name: "Synthetic Practice",
      email: "billing@example.test",
      metadata: { org_id: ORG },
    });
  });
});

describe("mapStripeEvent", () => {
  it("ignores event types outside the six", () => {
    expect(mapStripeEvent({ id: "evt_x", type: "charge.succeeded", created: 1, data: { object: {} } })).toBeNull();
  });

  it("converts the Stripe created time to ISO before mapping", () => {
    const mapped = mapStripeEvent({
      id: "evt_sub",
      type: "customer.subscription.updated",
      created: 1_700_000_000,
      data: {
        object: {
          id: "sub_1",
          customer: "cus_1",
          status: "active",
          metadata: { org_id: ORG },
          items: {
            data: [
              {
                price: { id: "price_1", lookup_key: "starter_monthly" },
                current_period_start: 1_699_000_000,
                current_period_end: 1_701_600_000,
              },
            ],
          },
        },
      },
    });
    expect(mapped).not.toBeNull();
    expect(mapped?.created).toBe(new Date(1_700_000_000 * 1000).toISOString());
    expect(mapped?.event_id).toBe("evt_sub");
  });
});
