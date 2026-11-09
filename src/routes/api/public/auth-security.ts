import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/api/public/auth-security")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { handleAuthSecurity } = await import("@/backend/fns/auth-security.server");
        return handleAuthSecurity(request);
      },
    },
  },
});
