import { createFileRoute } from "@tanstack/react-router";

// Entry point for the app's backend services. Each service checks the caller
// itself (signed-in user token, service key, or webhook secret).
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
};

async function handle(request: Request, name: string) {
  const { runFunction } = await import("@/backend/fns/registry.server");
  return runFunction(name, request);
}

export const Route = createFileRoute("/api/public/fn/$name")({
  server: {
    handlers: {
      OPTIONS: async () => new Response("ok", { headers: cors }),
      POST: async ({ request, params }) => handle(request, params.name),
      GET: async ({ request, params }) => handle(request, params.name),
    },
  },
});
