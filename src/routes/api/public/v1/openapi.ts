import { createFileRoute } from "@tanstack/react-router";
import spec from "@/data/enterprise-openapi.json";
export const Route = createFileRoute("/api/public/v1/openapi")({
  server: {
    handlers: {
      GET: () => Response.json(spec, { headers: { "Cache-Control": "public, max-age=300" } }),
    },
  },
});
