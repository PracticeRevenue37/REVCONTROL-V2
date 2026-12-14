import { createFileRoute } from "@tanstack/react-router";

// Supabase Auth "Send Email" hook. The handler verifies the standard-webhooks signature before anything else.
export const Route = createFileRoute("/api/public/auth-email-hook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { handleAuthEmailHook } = await import("@/backend/fns/auth-email-hook.server");
        return handleAuthEmailHook(request);
      },
    },
  },
});
