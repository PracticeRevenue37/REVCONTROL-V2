import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/api/public/data-security")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { handleDataSecurity } = await import("@/backend/fns/data-security.server");
        return handleDataSecurity(request).catch(() =>
          Response.json({ error: "Security service unavailable." }, { status: 503 }),
        );
      },
    },
  },
});
