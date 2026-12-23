import { describe, expect, it } from "vitest";
import { mapStripeEvent, unixToIso } from "@/lib/billing";

// Snapshot payload fixtures. The destination uses API version 2026-12-16.endive (the SDK default).
// In that version the subscription period lives on items.data[0], and an invoice's subscription
// reference lives on parent.subscription_details. Old-shape fixtures are kept alongside.

const ORG = "11111111-1111-4111-8111-111111111111";
const START = 1_700_000_000;
const END = 1_702_592_000;

const item2026 = {
  price: { id: "price_synthetic", lookup_key: "starter_monthly" },
  current_period_start: START,
  current_period_end: END,
};

const subscription2026 = {
  id: "sub_synthetic",
  object: "subscription",
  customer: "cus_synthetic",
  status: "active",
  cancel_at_period_end: false,
  metadata: { org_id: ORG },
  items: { object: "list", data: [item2026] },
};

const invoice2026 = {
  id: "in_synthetic",
  object: "invoice",
  customer: "cus_synthetic",
  status: "paid",
  amount_paid: 9900,
  amount_due: 9900,
  parent: {
    type: "subscription_details",
    quote_details: null,
    subscription_details: {
      subscription: "sub_synthetic",
      metadata: { org_id: ORG },
    },
  },
};

describe("2026-12-16 subscription shape", () => {
  it("reads the period from items.data[0] when the top level has none", () => {
    const mapped = mapStripeEvent({
      id: "evt_sub_2026",
      type: "customer.subscription.updated",
      created: START,
      data: { object: subscription2026 },
    });
    expect(mapped).toMatchObject({
      subscription_id: "sub_synthetic",
      org_id: ORG,
      price_id: "price_synthetic",
      lookup_key: "starter_monthly",
      status: "active",
      period_start: unixToIso(START),
      period_end: unixToIso(END),
      cancel_at_period_end: false,
    });
  });

  it("returns a null period, not a crash, when no items are present", () => {
    const mapped = mapStripeEvent({
      id: "evt_sub_noitems",
      type: "customer.subscription.updated",
      created: START,
      data: { object: { ...subscription2026, items: { object: "list", data: [] } } },
    });
    expect(mapped).toMatchObject({ period_start: null, period_end: null, org_id: ORG });
  });

  it("still reads top-level periods from the old shape", () => {
    const mapped = mapStripeEvent({
      id: "evt_sub_old",
      type: "customer.subscription.created",
      created: START,
      data: {
        object: {
          ...subscription2026,
          items: { object: "list", data: [{ price: item2026.price }] },
          current_period_start: START,
          current_period_end: END,
        },
      },
    });
    expect(mapped).toMatchObject({ period_start: unixToIso(START), period_end: unixToIso(END) });
  });
});

describe("2026-12-16 invoice shape", () => {
  it("finds the subscription and org through parent.subscription_details", () => {
    const mapped = mapStripeEvent({
      id: "evt_inv_paid",
      type: "invoice.paid",
      created: START,
      data: { object: invoice2026 },
    });
    expect(mapped).toMatchObject({
      event_id: "evt_inv_paid",
      customer_id: "cus_synthetic",
      subscription_id: "sub_synthetic",
      org_id: ORG,
      status: "paid",
      amount_cents: 9900,
    });
  });

  it("uses amount_due for a failed payment and keeps the org from parent metadata", () => {
    const mapped = mapStripeEvent({
      id: "evt_inv_failed",
      type: "invoice.payment_failed",
      created: START,
      data: { object: { ...invoice2026, status: "open", amount_paid: 0, amount_due: 9900 } },
    });
    expect(mapped).toMatchObject({
      subscription_id: "sub_synthetic",
      org_id: ORG,
      amount_cents: 9900,
    });
  });

  it("returns a null org and subscription for an invoice with no subscription parent", () => {
    const mapped = mapStripeEvent({
      id: "evt_inv_oneoff",
      type: "invoice.paid",
      created: START,
      data: {
        object: {
          id: "in_oneoff",
          customer: "cus_synthetic",
          status: "paid",
          amount_paid: 500,
          parent: null,
        },
      },
    });
    expect(mapped).toMatchObject({
      customer_id: "cus_synthetic",
      subscription_id: null,
      org_id: null,
    });
  });

  it("still reads a top-level invoice.subscription from the old shape", () => {
    const mapped = mapStripeEvent({
      id: "evt_inv_old",
      type: "invoice.paid",
      created: START,
      data: {
        object: {
          id: "in_old",
          customer: "cus_synthetic",
          subscription: "sub_old",
          status: "paid",
          amount_paid: 9900,
          metadata: { org_id: ORG },
        },
      },
    });
    expect(mapped).toMatchObject({ subscription_id: "sub_old", org_id: ORG });
  });
});
