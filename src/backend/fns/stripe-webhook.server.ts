// Stripe webhook: verifies the signature (5-minute tolerance) before reading the event, then applies it once.
// billing_apply_event keeps the event id as its idempotency key, so retries and duplicates change nothing.
import Stripe from "stripe";
import { loadStripe, loose, type LooseResult } from "./_shared/stripe.server";
import { isBlockingSubscriptionStatus, isWebhookSecretShape, mapStripeEvent } from "@/lib/billing";

const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

const MAX_BYTES = 256_000;
const TOLERANCE_SECONDS = 300;

// A deadlock or serialization failure rolls the whole event back, so one retry is safe (the event id is idempotent).
const RETRY_SQLSTATES = new Set(["40P01", "40001"]);
const RETRY_DELAY_MS = 200;

// SQLSTATE is five characters of digits and capital letters. PostgREST's own codes (PGRST...) are longer,
// so they fall through to "unknown" along with any error that has no code.
const SQLSTATE = /^[0-9A-Z]{5}$/;
export function sqlstateOf(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" && SQLSTATE.test(code) ? code : "unknown";
}

const SUBSCRIPTION_ID = /^sub_[A-Za-z0-9_]{1,100}$/;

/**
 * Subscription events are mapped from the subscription as Stripe holds it now, not from the event body. Stripe does not
 * deliver events in order, so an older event would otherwise write an older state. The stale guard in billing_apply_event
 * still rejects events older than the stored one. Returns the event to map, or the reply to send instead.
 */
async function currentSubscription(
  event: Stripe.Event,
): Promise<{ event: Stripe.Event } | { reply: Response }> {
  if (!event.type.startsWith("customer.subscription.")) return { event };
  const id = (event.data.object as { id?: unknown }).id;
  if (typeof id !== "string" || !SUBSCRIPTION_ID.test(id)) {
    console.error(
      JSON.stringify({ fn: "stripe-webhook", code: "SUBSCRIPTION_NOT_FOUND", type: event.type }),
    );
    return { reply: reply({ received: true, outcome: "ignored" }, 200) };
  }
  const load = await loadStripe();
  if (!load.ok)
    return { reply: reply({ error: "Billing is not available right now.", code: load.code }, 503) };
  try {
    const snapshot = await load.stripe.subscriptions.retrieve(id);
    return { event: { ...event, data: { ...event.data, object: snapshot } } as Stripe.Event };
  } catch (error) {
    // resource_missing (404): the subscription no longer exists in Stripe, so there is nothing to apply.
    const { code, statusCode } = (error ?? {}) as { code?: unknown; statusCode?: unknown };
    if (code === "resource_missing" || statusCode === 404) {
      console.error(
        JSON.stringify({ fn: "stripe-webhook", code: "SUBSCRIPTION_NOT_FOUND", type: event.type }),
      );
      return { reply: reply({ received: true, outcome: "ignored" }, 200) };
    }
    // Anything else (network, rate limit, Stripe outage): 503 makes Stripe retry the event later.
    console.error(
      JSON.stringify({ fn: "stripe-webhook", code: "SUBSCRIPTION_FETCH_FAILED", type: event.type }),
    );
    return { reply: reply({ error: "Could not read the subscription. Stripe will retry." }, 503) };
  }
}

export async function handleStripeWebhook(request: Request): Promise<Response> {
  if (request.method !== "POST") return reply({ error: "Method not allowed." }, 405);
  const secret = process.env["STRIPE_WEBHOOK_SECRET"] ?? "";
  if (!isWebhookSecretShape(secret)) return reply({ error: "Not configured." }, 503);
  const signature = request.headers.get("stripe-signature");
  if (!signature) return reply({ error: "Invalid signature." }, 400);
  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > MAX_BYTES)
    return reply({ error: "Payload too large." }, 413);

  let event: Stripe.Event;
  try {
    event = await Stripe.webhooks.constructEventAsync(
      raw,
      signature,
      secret,
      TOLERANCE_SECONDS,
      Stripe.createSubtleCryptoProvider(),
    );
  } catch {
    // No detail: the reason for a rejected signature is not useful to the caller.
    return reply({ error: "Invalid signature." }, 400);
  }

  const current = await currentSubscription(event);
  if ("reply" in current) return current.reply;
  const mapped = mapStripeEvent(current.event as unknown as Parameters<typeof mapStripeEvent>[0]);
  if (!mapped) return reply({ received: true, outcome: "ignored" }, 200);

  // Organization for invoice events: from the subscription metadata, else from the linked customer.
  if (!mapped.org_id && mapped.customer_id) {
    const link = (await loose()
      .from("billing_customers")
      .select("org_id")
      .eq("stripe_customer_id", mapped.customer_id)
      .maybeSingle()) as LooseResult;
    const orgId = (link.data as { org_id?: string } | null)?.org_id;
    if (orgId) mapped.org_id = orgId;
  }

  // One subscription per organization: an event for a different subscription id than the stored one, while the
  // stored one is still blocking, is ignored and logged. It is never written over the stored row.
  const conflict = await conflictsWithStored(mapped, event.type);
  if (conflict === "error")
    return reply({ error: "Could not record the event.", code: "unknown" }, 500);
  if (conflict === "conflict") {
    console.error(
      JSON.stringify({ fn: "stripe-webhook", code: "SUBSCRIPTION_CONFLICT", type: event.type }),
    );
    return reply({ received: true, outcome: "conflict_ignored" }, 200);
  }

  let applied = await applyOnce(mapped);
  if (applied.error && RETRY_SQLSTATES.has(sqlstateOf(applied.error))) {
    await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    applied = await applyOnce(mapped);
  }
  if (applied.error) {
    // Only the Postgres SQLSTATE (for example 40P01 or 42501) leaves this function: no message, details or hint.
    // A 500 makes Stripe retry the event later; Stripe is the only caller that sees the body.
    const sqlstate = sqlstateOf(applied.error);
    console.error(
      JSON.stringify({
        fn: "stripe-webhook",
        code: "APPLY_FAILED",
        sqlstate,
        type: event.type,
      }),
    );
    return reply({ error: "Could not record the event.", code: sqlstate }, 500);
  }
  const outcome = (applied.data as { outcome?: string } | null)?.outcome ?? "unknown";
  if (outcome === "unknown_price" || outcome === "no_org")
    console.error(
      JSON.stringify({ fn: "stripe-webhook", code: outcome.toUpperCase(), type: event.type }),
    );
  return reply({ received: true, outcome }, 200);
}

async function applyOnce(mapped: Record<string, unknown>): Promise<LooseResult> {
  return (await loose().rpc("billing_apply_event", { p_event: mapped })) as LooseResult;
}

/**
 * "conflict" when the organization stores a different, still-blocking subscription id. Checkout events never conflict:
 * they link the customer and do not change the stored subscription. "error" when the stored row cannot be read.
 */
async function conflictsWithStored(
  mapped: { org_id: string | null; subscription_id: string | null },
  type: string,
): Promise<"ok" | "conflict" | "error"> {
  if (type === "checkout.session.completed" || !mapped.org_id || !mapped.subscription_id)
    return "ok";
  const row = (await loose()
    .from("org_subscriptions")
    .select("stripe_subscription_id,status")
    .eq("org_id", mapped.org_id)
    .maybeSingle()) as LooseResult;
  if (row.error) return "error";
  const stored = row.data as { stripe_subscription_id?: string | null; status?: string } | null;
  const differs =
    !!stored?.stripe_subscription_id && stored.stripe_subscription_id !== mapped.subscription_id;
  return differs && isBlockingSubscriptionStatus(stored?.status) ? "conflict" : "ok";
}

export const getHandler = () => handleStripeWebhook;
