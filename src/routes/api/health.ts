import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/api/health")({
  server: {
    handlers: {
      GET: async () => {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const flag = await supabaseAdmin.rpc("feature_enabled", { p_flag: "status_page" });
        if (flag.error)
          return Response.json(
            { error: "Status unavailable" },
            { status: 503, headers: { "Cache-Control": "no-store" } },
          );
        if (flag.data !== true)
          return Response.json({ comingSoon: true }, { headers: { "Cache-Control": "no-store" } });
        const { checkHealth } = await import("@/backend/fns/_shared/health.server");
        const [h, notes] = await Promise.all([
          checkHealth(),
          supabaseAdmin
            .from("status_incidents")
            .select("id,component,note,status,created_at")
            .order("created_at", { ascending: false })
            .limit(50),
        ]);
        if (notes.error)
          return Response.json(
            { error: "Incident status unavailable" },
            { status: 503, headers: { "Cache-Control": "no-store" } },
          );
        return Response.json(
          {
            status: h.status,
            checkedAt: h.checkedAt,
            checks: h.checks,
            incidents: notes.data ?? [],
          },
          { status: h.status === "down" ? 503 : 200, headers: { "Cache-Control": "no-store" } },
        );
      },
    },
  },
});
