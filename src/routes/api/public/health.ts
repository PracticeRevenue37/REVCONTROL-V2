import { createFileRoute } from "@tanstack/react-router";

// Public uptime-monitor endpoint. Returns component status and queue counts only — no PHI, no user data.
export const Route = createFileRoute("/api/public/health")({
  server: {
    handlers: {
      GET: async () => {
        const { checkHealth } = await import("@/backend/fns/_shared/health.server");
        const h = await checkHealth();
        return Response.json(h, {
          status: h.status === "down" ? 503 : 200,
          headers: { "Cache-Control": "no-store" },
        });
      },
    },
  },
});
