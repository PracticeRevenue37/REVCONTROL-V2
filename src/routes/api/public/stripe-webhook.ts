import { createFileRoute } from "@tanstack/react-router";

// Stripe webhook. The handler verifies the Stripe-Signature header on the raw body before anything else.
export const Route = createFileRoute("/api/public/stripe-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { handleStripeWebhook } = await import("@/backend/fns/stripe-webhook.server");
        return handleStripeWebhook(request);
      },
    },
  },
});
