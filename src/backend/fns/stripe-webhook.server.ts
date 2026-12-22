// Stripe webhook: verifies the signature (5-minute tolerance) before reading the event, then applies it once.
// billing_apply_event keeps the event id as its idempotency key, so retries and duplicates change nothing.
import Stripe from "stripe";
import { loose, type LooseResult } from "./_shared/stripe.server";
import { isWebhookSecretShape, mapStripeEvent } from "@/lib/billing";

const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

const MAX_BYTES = 256_000;
const TOLERANCE_SECONDS = 300;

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

  const mapped = mapStripeEvent(event as unknown as Parameters<typeof mapStripeEvent>[0]);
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

  const applied = (await loose().rpc("billing_apply_event", { p_event: mapped })) as LooseResult;
  if (applied.error) {
    // Fixed code only. A 500 makes Stripe retry the event later.
    console.error(JSON.stringify({ fn: "stripe-webhook", code: "APPLY_FAILED", type: event.type }));
    return reply({ error: "Could not record the event." }, 500);
  }
  const outcome = (applied.data as { outcome?: string } | null)?.outcome ?? "unknown";
  if (outcome === "unknown_price" || outcome === "no_org")
    console.error(
      JSON.stringify({ fn: "stripe-webhook", code: outcome.toUpperCase(), type: event.type }),
    );
  return reply({ received: true, outcome }, 200);
}

export const getHandler = () => handleStripeWebhook;
