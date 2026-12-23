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

// Cancel from the customer portal, then reactivation (2026-12-16.endive, billing_mode flexible).
const CANCEL_AT = 1_800_696_660; // equals the current period end in this fixture
const cancelRequested = {
  ...subscription2026,
  cancel_at: CANCEL_AT,
  cancel_at_period_end: false,
  canceled_at: 1_798_021_578,
  cancellation_details: { reason: "cancellation_requested", comment: null, feedback: null },
};
const reactivated = {
  ...subscription2026,
  cancel_at: null,
  cancel_at_period_end: false,
  canceled_at: null,
  cancellation_details: { reason: null, comment: null, feedback: null },
};

describe("2026-12-16 cancel then reactivate", () => {
  it("a cancel requested in the portal is a pending cancel even with cancel_at_period_end false", () => {
    const mapped = mapStripeEvent({
      id: "evt_cancel_requested",
      type: "customer.subscription.updated",
      created: START,
      data: {
        object: cancelRequested,
        previous_attributes: { cancel_at: null, canceled_at: null },
      },
    });
    expect(mapped).toMatchObject({
      subscription_id: "sub_synthetic",
      org_id: ORG,
      status: "active",
      period_end: unixToIso(END),
      cancel_at_period_end: true,
    });
  });

  it("reactivation (cancel_at back to null) clears the pending cancel", () => {
    const mapped = mapStripeEvent({
      id: "evt_reactivated",
      type: "customer.subscription.updated",
      created: START + 60,
      data: {
        object: reactivated,
        previous_attributes: { cancel_at: CANCEL_AT, canceled_at: 1_798_021_578 },
      },
    });
    expect(mapped).toMatchObject({ status: "active", cancel_at_period_end: false });
  });

  it("a canceled subscription is never shown as a pending cancel", () => {
    const mapped = mapStripeEvent({
      id: "evt_canceled_with_cancel_at",
      type: "customer.subscription.updated",
      created: START + 120,
      data: { object: { ...cancelRequested, status: "canceled" } },
    });
    expect(mapped).toMatchObject({ status: "canceled", cancel_at_period_end: false });
  });

  it("the legacy cancel_at_period_end true still maps to a pending cancel", () => {
    const mapped = mapStripeEvent({
      id: "evt_legacy_cancel",
      type: "customer.subscription.updated",
      created: START,
      data: { object: { ...subscription2026, cancel_at_period_end: true } },
    });
    expect(mapped).toMatchObject({ cancel_at_period_end: true });
  });
});
