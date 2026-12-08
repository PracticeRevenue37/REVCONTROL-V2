import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/live")({
  server: {
    handlers: {
      GET: () => Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } }),
    },
  },
});