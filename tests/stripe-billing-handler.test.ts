import { beforeEach, describe, expect, it, vi } from "vitest";

const f = vi.hoisted(() => {
  const state: {
    tables: Record<string, unknown>;
    rpcs: Record<string, unknown>;
    rpcCalls: Array<[string, unknown]>;
    stepUpError: boolean;
    auth: null | { user: { id: string; email: string }; ctx: Record<string, unknown> };
    stripeOk: boolean;
  } = {
    tables: {},
    rpcs: {},
    rpcCalls: [],
    stepUpError: false,
    auth: null,
    stripeOk: true,
  };
  const stripe = {
    customers: { create: vi.fn(async () => ({ id: "cus_new_synthetic" })) },
    checkout: {
      sessions: { create: vi.fn(async () => ({ url: "https://checkout.stripe.test/s" })) },
    },
    billingPortal: {
      sessions: { create: vi.fn(async () => ({ url: "https://portal.stripe.test/s" })) },
    },
    prices: { list: vi.fn(async () => ({ data: [{ id: "price_from_lookup" }] })) },
    subscriptions: { list: vi.fn(async () => ({ data: [] as Array<{ status: string }> })) },
  };
  return { state, stripe };
});

// Chainable query builder: every method returns the builder; awaiting it yields the table's result.
function builder(result: unknown) {
  const p: Record<string, unknown> = {};
  const self: unknown = new Proxy(p, {
    get(_t, prop) {
      if (prop === "then") {
        return (res: (v: unknown) => void) => res(result);
      }
      return () => self;
    },
  });
  return self;
}

vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: {} }));

vi.mock("@/backend/fns/_shared/security.server", () => ({
  authenticatedSecurity: vi.fn(async () => {
    const a = f.state.auth;
    if (!a) return null;
    return {
      user: a.user,
      ctx: a.ctx,
      db: {
        rpc: async (name: string) =>
          name === "security_require_step_up"
            ? { error: f.state.stepUpError ? { message: "stale" } : null }
            : { data: null, error: null },
      },
    };
  }),
}));

vi.mock("@/backend/fns/_shared/stripe.server", () => ({
  loose: () => ({
    from: (table: string) => builder(f.state.tables[table] ?? { data: null, error: null }),
    rpc: async (name: string, args: unknown) => {
      f.state.rpcCalls.push([name, args]);
      return f.state.rpcs[name] ?? { data: null, error: null };
    },
  }),
  loadStripe: async () =>
    f.state.stripeOk
      ? { ok: true, stripe: f.stripe, mode: "test" }
      : { ok: false, code: "STRIPE_NOT_CONFIGURED" },
  engineSetting: async () => null,
  Stripe: class {},
}));

vi.mock("@/lib/app-env", () => ({ APP_BASE_URL: "https://revcontrolai.com" }));

import { handleBilling } from "@/backend/fns/billing.server";

const ORG = "11111111-1111-4111-8111-111111111111";
const OWNER = {
  user: { id: "22222222-2222-4222-8222-222222222222", email: "owner@example.test" },
  ctx: { role: "practice_owner", org_id: ORG, is_test: false },
};
const STAFF = {
  user: { id: "33333333-3333-4333-8333-333333333333", email: "staff@example.test" },
  ctx: { role: "practice_staff", org_id: ORG, is_test: false },
};

const starter = {
  code: "starter",
  name: "Starter",
  price_cents: 9900,
  stripe_price_id: "price_starter_synthetic",
  stripe_lookup_key: null,
  checkout_enabled: true,
  contact_sales: false,
};

function post(body: unknown, headers: Record<string, string> = {}) {
  return new Request("https://revcontrolai.com/api/public/fn/billing", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  f.state.tables = {
    organizations: { data: { id: ORG, name: "Synthetic Practice" }, error: null },
    billing_customers: { data: null, error: null },
    billing_plans: { data: starter, error: null },
  };
  f.state.rpcs = {};
  f.state.rpcCalls = [];
  f.state.stepUpError = false;
  f.state.auth = OWNER;
  f.state.stripeOk = true;
  f.stripe.customers.create.mockClear();
  f.stripe.checkout.sessions.create.mockClear();
  f.stripe.billingPortal.sessions.create.mockClear();
  f.stripe.prices.list.mockClear();
  f.stripe.subscriptions.list.mockReset();
  f.stripe.subscriptions.list.mockResolvedValue({ data: [] });
  process.env["SUPABASE_SERVICE_ROLE_KEY"] = "synthetic-service-key";
});

describe("billing checkout", () => {
  it("refuses a practice staff member", async () => {
    f.state.auth = STAFF;
    const res = await handleBilling(post({ action: "checkout", plan_code: "starter" }));
    expect(res.status).toBe(403);
    expect(f.stripe.checkout.sessions.create).not.toHaveBeenCalled();
  });

  it("refuses without a fresh step-up", async () => {
    f.state.stepUpError = true;
    const res = await handleBilling(post({ action: "checkout", plan_code: "starter" }));
    expect(res.status).toBe(403);
    expect(f.stripe.checkout.sessions.create).not.toHaveBeenCalled();
  });

  it("refuses an enterprise plan that is contact sales only", async () => {
    f.state.tables["billing_plans"] = {
      data: {
        ...starter,
        code: "enterprise",
        checkout_enabled: false,
        contact_sales: true,
        price_cents: null,
      },
      error: null,
    };
    const res = await handleBilling(post({ action: "checkout", plan_code: "enterprise" }));
    expect(res.status).toBe(400);
    expect(f.stripe.checkout.sessions.create).not.toHaveBeenCalled();
  });

  it("refuses when Stripe is not configured (live key without the flag)", async () => {
    f.state.stripeOk = false;
    const res = await handleBilling(post({ action: "checkout", plan_code: "starter" }));
    expect(res.status).toBe(503);
    expect(f.stripe.checkout.sessions.create).not.toHaveBeenCalled();
  });

  it("creates the customer, links it, and opens a subscription checkout", async () => {
    const res = await handleBilling(post({ action: "checkout", plan_code: "starter" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ url: "https://checkout.stripe.test/s" });

    expect(f.stripe.customers.create).toHaveBeenCalledWith({
      name: "Synthetic Practice",
      email: "owner@example.test",
      metadata: { org_id: ORG },
    });
    expect(f.state.rpcCalls).toContainEqual([
      "billing_link_customer",
      { p_org: ORG, p_customer: "cus_new_synthetic" },
    ]);

    const [params] = f.stripe.checkout.sessions.create.mock.calls[0] as unknown as [
      Record<string, unknown>,
    ];
    expect(params).toMatchObject({
      mode: "subscription",
      customer: "cus_new_synthetic",
      client_reference_id: ORG,
      line_items: [{ price: "price_starter_synthetic", quantity: 1 }],
      automatic_tax: { enabled: false },
      allow_promotion_codes: false,
      success_url: "https://revcontrolai.com/app/billing?checkout=success",
      cancel_url: "https://revcontrolai.com/app/billing?checkout=cancel",
    });
  });

  it("looks the price up by lookup key when no price id is stored", async () => {
    f.state.tables["billing_plans"] = {
      data: { ...starter, stripe_price_id: null, stripe_lookup_key: "starter_monthly" },
      error: null,
    };
    f.state.tables["billing_customers"] = {
      data: { stripe_customer_id: "cus_existing", billing_email: "billing@example.test" },
      error: null,
    };
    const res = await handleBilling(post({ action: "checkout", plan_code: "starter" }));
    expect(res.status).toBe(200);
    expect(f.stripe.prices.list).toHaveBeenCalledWith({
      lookup_keys: ["starter_monthly"],
      limit: 1,
    });
    expect(f.stripe.customers.create).not.toHaveBeenCalled();
  });
});

describe("one subscription per organization (checkout guard)", () => {
  const withStored = (value: unknown) => {
    f.state.tables["org_subscriptions"] = { data: value, error: null };
  };
  const withCustomer = () => {
    f.state.tables["billing_customers"] = {
      data: { stripe_customer_id: "cus_existing", billing_email: null },
      error: null,
    };
  };

  it.each(["active", "trialing", "past_due", "incomplete", "paused"])(
    "refuses checkout when the stored status is %s",
    async (status) => {
      withStored({ status });
      const res = await handleBilling(post({ action: "checkout", plan_code: "starter" }));
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({
        error: "This practice already has a subscription. Use Manage billing to change plans.",
      });
      expect(f.stripe.customers.create).not.toHaveBeenCalled();
      expect(f.stripe.checkout.sessions.create).not.toHaveBeenCalled();
    },
  );

  it("refuses checkout with the pay-the-invoice message when the stored status is unpaid", async () => {
    withStored({ status: "unpaid" });
    const res = await handleBilling(post({ action: "checkout", plan_code: "starter" }));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      error:
        "This practice has an unpaid invoice. Pay the open invoice in Manage billing before you subscribe.",
    });
    expect(f.stripe.checkout.sessions.create).not.toHaveBeenCalled();
  });

  it("refuses checkout with the pay-the-invoice message when Stripe has an unpaid subscription", async () => {
    withCustomer();
    f.stripe.subscriptions.list.mockResolvedValue({ data: [{ status: "unpaid" }] });
    const res = await handleBilling(post({ action: "checkout", plan_code: "starter" }));
    expect(res.status).toBe(409);
    expect((await res.json()) as { error: string }).toMatchObject({
      error: expect.stringContaining("unpaid invoice"),
    });
    expect(f.stripe.checkout.sessions.create).not.toHaveBeenCalled();
  });

  it("a live subscription takes the subscription message over the unpaid message", async () => {
    withCustomer();
    f.stripe.subscriptions.list.mockResolvedValue({
      data: [{ status: "unpaid" }, { status: "active" }],
    });
    const res = await handleBilling(post({ action: "checkout", plan_code: "starter" }));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      error: "This practice already has a subscription. Use Manage billing to change plans.",
    });
  });

  it("allows checkout after a canceled subscription", async () => {
    withStored({ status: "canceled" });
    const res = await handleBilling(post({ action: "checkout", plan_code: "starter" }));
    expect(res.status).toBe(200);
    expect(f.stripe.checkout.sessions.create).toHaveBeenCalledTimes(1);
  });

  it("refuses checkout when Stripe has a live subscription the database row does not show", async () => {
    withCustomer();
    f.stripe.subscriptions.list.mockResolvedValue({ data: [{ status: "active" }] });
    const res = await handleBilling(post({ action: "checkout", plan_code: "starter" }));
    expect(res.status).toBe(409);
    expect(f.stripe.subscriptions.list).toHaveBeenCalledWith({
      customer: "cus_existing",
      status: "all",
      limit: 100,
    });
    expect(f.stripe.checkout.sessions.create).not.toHaveBeenCalled();
  });

  it("allows checkout when Stripe only has canceled subscriptions", async () => {
    withCustomer();
    f.stripe.subscriptions.list.mockResolvedValue({ data: [{ status: "canceled" }] });
    const res = await handleBilling(post({ action: "checkout", plan_code: "starter" }));
    expect(res.status).toBe(200);
  });

  it("fails closed with 503 when the stored row cannot be read", async () => {
    f.state.tables["org_subscriptions"] = { data: null, error: { message: "boom" } };
    const res = await handleBilling(post({ action: "checkout", plan_code: "starter" }));
    expect(res.status).toBe(503);
    expect(f.stripe.checkout.sessions.create).not.toHaveBeenCalled();
  });

  it("fails closed with 503 when Stripe cannot list subscriptions", async () => {
    withCustomer();
    f.stripe.subscriptions.list.mockRejectedValue(new Error("stripe down"));
    const res = await handleBilling(post({ action: "checkout", plan_code: "starter" }));
    expect(res.status).toBe(503);
    expect(f.stripe.checkout.sessions.create).not.toHaveBeenCalled();
  });
});

describe("billing portal", () => {
  it("refuses a practice staff member", async () => {
    f.state.auth = STAFF;
    const res = await handleBilling(post({ action: "portal" }));
    expect(res.status).toBe(403);
  });

  it("returns 409 when there is no billing account yet", async () => {
    const res = await handleBilling(post({ action: "portal" }));
    expect(res.status).toBe(409);
    expect(f.stripe.billingPortal.sessions.create).not.toHaveBeenCalled();
  });

  it("opens the portal for an existing customer", async () => {
    f.state.tables["billing_customers"] = {
      data: { stripe_customer_id: "cus_existing", billing_email: null },
      error: null,
    };
    const res = await handleBilling(post({ action: "portal" }));
    expect(res.status).toBe(200);
    expect(f.stripe.billingPortal.sessions.create).toHaveBeenCalledWith({
      customer: "cus_existing",
      return_url: "https://revcontrolai.com/app/billing",
    });
  });
});

describe("daily job", () => {
  it("refuses without the service key", async () => {
    const res = await handleBilling(post({ action: "daily" }));
    expect(res.status).toBe(401);
    expect(f.state.rpcCalls).toEqual([]);
  });

  it("runs the grace step and records usage for completed tier 1 runs", async () => {
    f.state.rpcs["billing_enforce_grace"] = { data: 2, error: null };
    f.state.rpcs["billing_record_run_usage"] = { data: 3, error: null };
    f.state.tables["audit_runs"] = { data: [{ id: "run-a" }, { id: "run-b" }], error: null };
    const res = await handleBilling(
      post({ action: "daily" }, { authorization: "Bearer synthetic-service-key" }),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ grace_ended: 2, runs_checked: 2, claims_recorded: 6 });
    const names = f.state.rpcCalls.map(([n]) => n);
    expect(names[0]).toBe("billing_enforce_grace");
    expect(names.filter((n) => n === "billing_record_run_usage")).toHaveLength(2);
  });
});
