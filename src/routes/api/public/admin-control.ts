import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/api/public/admin-control")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const { handleAdminControl } = await import("@/backend/fns/admin-control.server");
          return await handleAdminControl(request);
        } catch {
          return Response.json(
            { error: "Admin monitoring unavailable" },
            { status: 503, headers: { "Cache-Control": "no-store" } },
          );
        }
      },
    },
  },
});
