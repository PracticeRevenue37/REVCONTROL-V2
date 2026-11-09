import { Webhook } from "standardwebhooks";
import { decryptWithKey } from "./_shared/phi-keys.server";
import { approvedWebhookUrl, retryDelay, webhookPayload } from "@/lib/enterprise";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

/** Delivery deliberately fails off: arbitrary tenant URLs cannot safely use worker fetch/DNS. */
export async function runEnterpriseWebhooks(_db: SupabaseClient<Database>) {
  return { status: "unavailable", code: "DNS_SAFE_DELIVERY_NOT_CONFIGURED" };
}
/** Standard signing can be used once a DNS-safe relay owns the outbound network boundary. */
export async function signedWebhook(
  event: { id: string; org_id: string; event: string; entity_id: string; created_at: string },
  subscription: { url: string; secret_enc: string },
  approvedHosts: string[],
  timestamp = new Date(),
) {
  if (!approvedWebhookUrl(subscription.url, approvedHosts))
    throw new Error("WEBHOOK_DESTINATION_DENIED");
  const secret = await decryptWithKey(subscription.secret_enc);
  if (!secret) throw new Error("WEBHOOK_SIGNING_UNAVAILABLE");
  const payload = JSON.stringify(webhookPayload(event));
  return {
    payload,
    headers: {
      "Content-Type": "application/json",
      "webhook-id": event.id,
      "webhook-timestamp": String(Math.floor(timestamp.getTime() / 1000)),
      "webhook-signature": new Webhook(secret).sign(event.id, timestamp, payload),
    },
  };
}
export const deliveryRetry = (attempts: number) => ({
  status: attempts >= 6 ? "failed" : "pending",
  delaySeconds: retryDelay(attempts),
});
