import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BLOCKING_SUBSCRIPTION_STATUSES, isBlockingSubscriptionStatus } from "@/lib/billing";

// One rule for the server guard, the webhook conflict check and the Billing page buttons.
const root = join(__dirname, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");

describe("blocking subscription statuses", () => {
  it("are active, trialing, past_due, incomplete and paused", () => {
    expect([...BLOCKING_SUBSCRIPTION_STATUSES].sort()).toEqual(
      ["active", "incomplete", "past_due", "paused", "trialing"].sort(),
    );
  });

  it.each(["active", "trialing", "past_due", "incomplete", "paused"])("blocks %s", (s) => {
    expect(isBlockingSubscriptionStatus(s)).toBe(true);
  });

  it.each(["canceled", "unpaid", "incomplete_expired", "free", "", null, undefined])(
    "does not block %s",
    (s) => {
      expect(isBlockingSubscriptionStatus(s)).toBe(false);
    },
  );
});

describe("Billing page buttons", () => {
  const page = read("src/pages/portal/Billing.tsx");

  it("reads the same rule through the shared helper", () => {
    expect(page).toContain("isBlockingSubscriptionStatus(status.status)");
  });

  it("offers Change plan in the current-plan card and no longer labels Manage billing", () => {
    expect(page).toContain("Change plan");
    expect(page).not.toContain("Manage billing");
  });

  it("shows the note instead of Subscribe while a subscription exists", () => {
    const note = page.indexOf("Your practice already has a subscription");
    const subscribe = page.indexOf("Subscribe");
    expect(note).toBeGreaterThan(-1);
    expect(subscribe).toBeGreaterThan(note);
    expect(page).toContain("p.checkout_enabled && blocked");
  });
});

describe("server guard order", () => {
  const server = read("src/backend/fns/billing.server.ts");

  it("checks for an existing subscription before any Stripe customer or session is created", () => {
    const guard = server.indexOf("subscriptionState(orgId, stripe)");
    const customerCreate = server.indexOf("stripe.customers.create");
    const session = server.indexOf("stripe.checkout.sessions.create");
    expect(guard).toBeGreaterThan(-1);
    expect(guard).toBeLessThan(customerCreate);
    expect(guard).toBeLessThan(session);
  });
});
