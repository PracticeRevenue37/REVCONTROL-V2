import Stripe from "stripe";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const f = vi.hoisted(() => ({
  rpc: vi.fn(),
  from: vi.fn(),
  loadStripe: vi.fn(),
  stripe: { subscriptions: { retrieve: vi.fn() } },
}));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: { rpc: f.rpc, from: f.from },
}));
// Only loadStripe is replaced, so the webhook reads subscriptions through the fake Stripe client.
vi.mock("@/backend/fns/_shared/stripe.server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/backend/fns/_shared/stripe.server")>()),
  loadStripe: f.loadStripe,
}));

import { handleStripeWebhook } from "@/backend/fns/stripe-webhook.server";

const SECRET = "whsec_synthetic_test_secret";
const ORG = "11111111-1111-4111-8111-111111111111";
const URL_ = "https://revcontrolai.com/api/public/stripe-webhook";

function event(type: string, created: number, object: Record<string, unknown>) {
  return JSON.stringify({
    id: `evt_${type.replace(/\W/g, "_")}`,
    object: "event",
    type,
    created,
    data: { object },
  });
}

function subscriptionObject(status = "active") {
  return {
    id: "sub_synthetic",
    customer: "cus_synthetic",
    status,
    cancel_at_period_end: false,
    metadata: { org_id: ORG },
    items: {
      data: [
        {
          price: { id: "price_synthetic", lookup_key: "starter_monthly" },
          current_period_start: 1_700_000_000,
          current_period_end: 1_702_600_000,
        },
      ],
    },
  };
}

function signed(body: string, opts: { secret?: string; timestamp?: number } = {}) {
  const timestamp = opts.timestamp ?? Math.floor(Date.now() / 1000);
  const header = Stripe.webhooks.generateTestHeaderString({
    payload: body,
    secret: opts.secret ?? SECRET,
    timestamp,
  });
  return new Request(URL_, {
    method: "POST",
    body,
    headers: { "content-type": "application/json", "stripe-signature": header },
  });
}

// A query chain for org_subscriptions reads: select(...).eq(...).maybeSingle() resolves to the given result.
function selectChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  chain["select"] = () => chain;
  chain["eq"] = () => chain;
  chain["maybeSingle"] = async () => result;
  return chain;
}
const NO_ROW = { data: null, error: null };
const storedRow = (stripe_subscription_id: string, status: string) => ({
  data: { stripe_subscription_id, status },
  error: null,
});

beforeEach(() => {
  f.rpc.mockReset();
  f.from.mockReset();
  f.from.mockImplementation(() => selectChain(NO_ROW));
  // Default: Stripe returns the subscription as it is now, with the id that was asked for.
  f.stripe.subscriptions.retrieve.mockReset();
  f.stripe.subscriptions.retrieve.mockImplementation(async (id: string) => ({
    ...subscriptionObject(),
    id,
  }));
  f.loadStripe.mockReset();
  f.loadStripe.mockResolvedValue({ ok: true, stripe: f.stripe });
  process.env["STRIPE_WEBHOOK_SECRET"] = SECRET;
});

describe("stripe webhook", () => {
  it("returns 503 when the webhook secret is not configured", async () => {
    process.env["STRIPE_WEBHOOK_SECRET"] = "";
    const res = await handleStripeWebhook(signed(event("invoice.paid", 1, {})));
    expect(res.status).toBe(503);
    expect(f.rpc).not.toHaveBeenCalled();
  });

  it("rejects a request without a signature header", async () => {
    const res = await handleStripeWebhook(
      new Request(URL_, { method: "POST", body: event("invoice.paid", 1, {}) }),
    );
    expect(res.status).toBe(400);
    expect(f.rpc).not.toHaveBeenCalled();
  });

  it("rejects a bad signature without calling the database", async () => {
    const body = event(
      "customer.subscription.updated",
      Math.floor(Date.now() / 1000),
      subscriptionObject(),
    );
    const res = await handleStripeWebhook(signed(body, { secret: "whsec_wrong" }));
    expect(res.status).toBe(400);
    expect(f.rpc).not.toHaveBeenCalled();
  });

  it("rejects a signature older than the 5-minute tolerance", async () => {
    const old = Math.floor(Date.now() / 1000) - 400;
    const body = event("customer.subscription.updated", old, subscriptionObject());
    const res = await handleStripeWebhook(signed(body, { timestamp: old }));
    expect(res.status).toBe(400);
    expect(f.rpc).not.toHaveBeenCalled();
  });

  it("acknowledges unrelated event types without recording them", async () => {
    const body = event("charge.succeeded", Math.floor(Date.now() / 1000), {});
    const res = await handleStripeWebhook(signed(body));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ received: true, outcome: "ignored" });
    expect(f.rpc).not.toHaveBeenCalled();
  });

  it("applies a valid subscription event with an ISO created time", async () => {
    const created = Math.floor(Date.now() / 1000);
    f.rpc.mockResolvedValue({ data: { outcome: "applied" }, error: null });
    const res = await handleStripeWebhook(
      signed(event("customer.subscription.updated", created, subscriptionObject())),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ received: true, outcome: "applied" });
    expect(f.rpc).toHaveBeenCalledTimes(1);
    const [fn, args] = f.rpc.mock.calls[0] as [string, { p_event: Record<string, unknown> }];
    expect(fn).toBe("billing_apply_event");
    expect(args.p_event["created"]).toBe(new Date(created * 1000).toISOString());
    expect(args.p_event["org_id"]).toBe(ORG);
  });

  it("returns 200 with the outcome for a duplicate event", async () => {
    f.rpc.mockResolvedValue({ data: { outcome: "duplicate" }, error: null });
    const res = await handleStripeWebhook(
      signed(event("invoice.paid", Math.floor(Date.now() / 1000), {})),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ received: true, outcome: "duplicate" });
  });

  it("returns 500 when recording fails so Stripe retries", async () => {
    f.rpc.mockResolvedValue({ data: null, error: { message: "boom" } });
    const res = await handleStripeWebhook(
      signed(
        event("customer.subscription.updated", Math.floor(Date.now() / 1000), subscriptionObject()),
      ),
    );
    expect(res.status).toBe(500);
  });

  describe("failure body and log", () => {
    const SECRET_TEXT = "SECRET-DETAIL-do-not-leak";
    let logs: string[];

    beforeEach(() => {
      logs = [];
      vi.spyOn(console, "error").mockImplementation((line: unknown) => {
        logs.push(String(line));
      });
    });
    afterEach(() => {
      vi.restoreAllMocks();
    });

    it("returns only the SQLSTATE in the 500 body, never the message, details or hint", async () => {
      f.rpc.mockResolvedValue({
        data: null,
        error: { code: "40P01", message: SECRET_TEXT, details: SECRET_TEXT, hint: SECRET_TEXT },
      });
      const res = await handleStripeWebhook(
        signed(
          event(
            "customer.subscription.created",
            Math.floor(Date.now() / 1000),
            subscriptionObject(),
          ),
        ),
      );
      expect(res.status).toBe(500);
      const text = await res.text();
      expect(JSON.parse(text)).toEqual({ error: "Could not record the event.", code: "40P01" });
      expect(text).not.toContain(SECRET_TEXT);
    });

    it("logs only the fixed code, the SQLSTATE and the event type", async () => {
      f.rpc.mockResolvedValue({
        data: null,
        error: { code: "23505", message: SECRET_TEXT, details: SECRET_TEXT },
      });
      await handleStripeWebhook(signed(event("invoice.paid", Math.floor(Date.now() / 1000), {})));
      expect(logs).toHaveLength(1);
      expect(JSON.parse(logs[0] as string)).toEqual({
        fn: "stripe-webhook",
        code: "APPLY_FAILED",
        sqlstate: "23505",
        type: "invoice.paid",
      });
      expect(logs.join("\n")).not.toContain(SECRET_TEXT);
    });

    it("reports 'unknown' for a PostgREST code or an error with no code", async () => {
      f.rpc.mockResolvedValue({ data: null, error: { code: "PGRST116", message: SECRET_TEXT } });
      const pgrst = await handleStripeWebhook(
        signed(event("invoice.paid", Math.floor(Date.now() / 1000), {})),
      );
      expect(await pgrst.json()).toEqual({ error: "Could not record the event.", code: "unknown" });

      f.rpc.mockResolvedValue({ data: null, error: { message: SECRET_TEXT } });
      const plain = await handleStripeWebhook(
        signed(event("invoice.paid", Math.floor(Date.now() / 1000), {})),
      );
      const body = await plain.text();
      expect(JSON.parse(body)).toEqual({ error: "Could not record the event.", code: "unknown" });
      expect(body).not.toContain(SECRET_TEXT);
      expect(logs.join("\n")).not.toContain(SECRET_TEXT);
    });
  });
});

describe("one subscription per organization", () => {
  let logs: string[];
  beforeEach(() => {
    logs = [];
    vi.spyOn(console, "error").mockImplementation((line: unknown) => {
      logs.push(String(line));
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const now = () => Math.floor(Date.now() / 1000);

  it("ignores a subscription event for a different id while the stored one is active", async () => {
    f.from.mockImplementation(() => selectChain(storedRow("sub_OTHER_synthetic", "active")));
    const res = await handleStripeWebhook(
      signed(event("customer.subscription.updated", now(), subscriptionObject())),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ received: true, outcome: "conflict_ignored" });
    expect(f.rpc).not.toHaveBeenCalled();
    expect(logs).toHaveLength(1);
    expect(JSON.parse(logs[0] as string)).toEqual({
      fn: "stripe-webhook",
      code: "SUBSCRIPTION_CONFLICT",
      type: "customer.subscription.updated",
    });
  });

  it("ignores an invoice for a different subscription while the stored one is past_due", async () => {
    f.from.mockImplementation(() => selectChain(storedRow("sub_OTHER_synthetic", "past_due")));
    const invoice = {
      id: "in_synthetic",
      customer: "cus_synthetic",
      status: "paid",
      amount_paid: 9900,
      parent: {
        subscription_details: { subscription: "sub_synthetic", metadata: { org_id: ORG } },
      },
    };
    const res = await handleStripeWebhook(signed(event("invoice.paid", now(), invoice)));
    expect(await res.json()).toEqual({ received: true, outcome: "conflict_ignored" });
    expect(f.rpc).not.toHaveBeenCalled();
  });

  it("applies the same subscription id, a canceled stored row, and checkout events", async () => {
    f.rpc.mockResolvedValue({ data: { outcome: "applied" }, error: null });
    f.from.mockImplementation(() => selectChain(storedRow("sub_synthetic", "active")));
    await handleStripeWebhook(
      signed(event("customer.subscription.updated", now(), subscriptionObject())),
    );
    expect(f.rpc).toHaveBeenCalledTimes(1);

    f.rpc.mockClear();
    f.from.mockImplementation(() => selectChain(storedRow("sub_OTHER_synthetic", "canceled")));
    await handleStripeWebhook(
      signed(event("customer.subscription.created", now(), subscriptionObject())),
    );
    expect(f.rpc).toHaveBeenCalledTimes(1);

    f.rpc.mockClear();
    f.from.mockImplementation(() => selectChain(storedRow("sub_OTHER_synthetic", "active")));
    const checkout = {
      id: "cs_synthetic",
      customer: "cus_synthetic",
      client_reference_id: ORG,
      subscription: "sub_synthetic",
      amount_total: 9900,
    };
    await handleStripeWebhook(signed(event("checkout.session.completed", now(), checkout)));
    expect(f.rpc).toHaveBeenCalledTimes(1);
  });

  it("returns 500 with the fixed code when the stored row cannot be read", async () => {
    f.from.mockImplementation(() =>
      selectChain({ data: null, error: { code: "42501", message: "x" } }),
    );
    const res = await handleStripeWebhook(
      signed(event("customer.subscription.updated", now(), subscriptionObject())),
    );
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "Could not record the event.", code: "unknown" });
    expect(f.rpc).not.toHaveBeenCalled();
  });
});

describe("retry on deadlock or serialization failure", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const now = () => Math.floor(Date.now() / 1000);

  it("retries once after 40P01 and succeeds", async () => {
    f.rpc
      .mockResolvedValueOnce({ data: null, error: { code: "40P01", message: "deadlock" } })
      .mockResolvedValueOnce({ data: { outcome: "applied" }, error: null });
    const res = await handleStripeWebhook(
      signed(event("customer.subscription.updated", now(), subscriptionObject())),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ received: true, outcome: "applied" });
    expect(f.rpc).toHaveBeenCalledTimes(2);
  });

  it("retries once after 40001 and returns 500 with the code if the retry also fails", async () => {
    f.rpc.mockResolvedValue({ data: null, error: { code: "40001", message: "serialize" } });
    const res = await handleStripeWebhook(
      signed(event("customer.subscription.updated", now(), subscriptionObject())),
    );
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "Could not record the event.", code: "40001" });
    expect(f.rpc).toHaveBeenCalledTimes(2);
  });

  it("does not retry other SQLSTATEs", async () => {
    f.rpc.mockResolvedValue({ data: null, error: { code: "23505", message: "unique" } });
    const res = await handleStripeWebhook(
      signed(event("customer.subscription.updated", now(), subscriptionObject())),
    );
    expect(res.status).toBe(500);
    expect(f.rpc).toHaveBeenCalledTimes(1);
  });
});

describe("subscription events are read from Stripe, not from the event body", () => {
  let logs: string[];
  beforeEach(() => {
    logs = [];
    vi.spyOn(console, "error").mockImplementation((line: unknown) => {
      logs.push(String(line));
    });
    f.rpc.mockResolvedValue({ data: { outcome: "applied" }, error: null });
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const now = () => Math.floor(Date.now() / 1000);

  it("maps the current Stripe snapshot when the event body is older", async () => {
    // The event says active; Stripe now says past_due. The applied state is the current one.
    f.stripe.subscriptions.retrieve.mockResolvedValue({
      ...subscriptionObject("past_due"),
      id: "sub_synthetic",
    });
    const created = now();
    const res = await handleStripeWebhook(
      signed(event("customer.subscription.updated", created, subscriptionObject("active"))),
    );
    expect(res.status).toBe(200);
    expect(f.stripe.subscriptions.retrieve).toHaveBeenCalledWith("sub_synthetic");
    const [, args] = f.rpc.mock.calls[0] as [string, { p_event: Record<string, unknown> }];
    expect(args.p_event["status"]).toBe("past_due");
    // The event time still drives the stale guard.
    expect(args.p_event["created"]).toBe(new Date(created * 1000).toISOString());
  });

  it("returns 503 and applies nothing when Stripe cannot be reached, so Stripe retries", async () => {
    f.stripe.subscriptions.retrieve.mockRejectedValue(new Error("connect ECONNRESET"));
    const res = await handleStripeWebhook(
      signed(event("customer.subscription.updated", now(), subscriptionObject())),
    );
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({
      error: "Could not read the subscription. Stripe will retry.",
    });
    expect(f.rpc).not.toHaveBeenCalled();
    expect(JSON.parse(logs[0] as string)).toEqual({
      fn: "stripe-webhook",
      code: "SUBSCRIPTION_FETCH_FAILED",
      type: "customer.subscription.updated",
    });
  });

  it("returns 503 for a Stripe rate limit or server error too", async () => {
    f.stripe.subscriptions.retrieve.mockRejectedValue(
      Object.assign(new Error("rate"), { code: "rate_limit", statusCode: 429 }),
    );
    const res = await handleStripeWebhook(
      signed(event("customer.subscription.deleted", now(), subscriptionObject())),
    );
    expect(res.status).toBe(503);
    expect(f.rpc).not.toHaveBeenCalled();
  });

  it("returns 200 ignored and applies nothing when the subscription is not found", async () => {
    f.stripe.subscriptions.retrieve.mockRejectedValue(
      Object.assign(new Error("No such subscription"), {
        code: "resource_missing",
        statusCode: 404,
      }),
    );
    const res = await handleStripeWebhook(
      signed(event("customer.subscription.updated", now(), subscriptionObject())),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ received: true, outcome: "ignored" });
    expect(f.rpc).not.toHaveBeenCalled();
    expect(JSON.parse(logs[0] as string)).toEqual({
      fn: "stripe-webhook",
      code: "SUBSCRIPTION_NOT_FOUND",
      type: "customer.subscription.updated",
    });
  });

  it("returns 503 when Stripe is not configured for this site", async () => {
    f.loadStripe.mockResolvedValue({ ok: false, code: "NOT_CONFIGURED" });
    const res = await handleStripeWebhook(
      signed(event("customer.subscription.updated", now(), subscriptionObject())),
    );
    expect(res.status).toBe(503);
    expect(f.stripe.subscriptions.retrieve).not.toHaveBeenCalled();
    expect(f.rpc).not.toHaveBeenCalled();
  });

  it("does not call Stripe for invoice or checkout events", async () => {
    const invoice = {
      id: "in_synthetic",
      customer: "cus_synthetic",
      status: "paid",
      amount_paid: 9900,
      parent: {
        subscription_details: { subscription: "sub_synthetic", metadata: { org_id: ORG } },
      },
    };
    await handleStripeWebhook(signed(event("invoice.paid", now(), invoice)));
    await handleStripeWebhook(
      signed(
        event("checkout.session.completed", now(), {
          id: "cs_synthetic",
          customer: "cus_synthetic",
          client_reference_id: ORG,
          subscription: "sub_synthetic",
          amount_total: 9900,
        }),
      ),
    );
    expect(f.stripe.subscriptions.retrieve).not.toHaveBeenCalled();
  });

  it("an unpaid stored subscription makes a different paid subscription a conflict", async () => {
    f.from.mockImplementation(() => selectChain(storedRow("sub_OTHER_synthetic", "unpaid")));
    const res = await handleStripeWebhook(
      signed(event("customer.subscription.created", now(), subscriptionObject("active"))),
    );
    expect(await res.json()).toEqual({ received: true, outcome: "conflict_ignored" });
    expect(f.rpc).not.toHaveBeenCalled();
  });
});
