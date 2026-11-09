import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/api/public/v1/$")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { handleEnterpriseApi } = await import("@/backend/fns/enterprise-api.server");
        return handleEnterpriseApi(request);
      },
    },
  },
});
