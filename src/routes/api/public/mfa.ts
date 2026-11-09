import { createFileRoute } from "@tanstack/react-router";
// Caller is verified inside the handler (bearer token, session validity, role/step-up per action).
export const Route = createFileRoute("/api/public/mfa")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { handleMfa } = await import("@/backend/fns/mfa.server");
        return handleMfa(request);
      },
    },
  },
});
