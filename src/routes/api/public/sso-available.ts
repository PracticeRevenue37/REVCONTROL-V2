import { createFileRoute } from "@tanstack/react-router";
// Tells the login page whether any organisation has SSO set up, so the button can be hidden when nobody uses it.
export const Route = createFileRoute("/api/public/sso-available")({
  server: {
    handlers: {
      GET: async () => {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { count } = await supabaseAdmin
          .from("organization_sso")
          .select("org_id", { count: "exact", head: true })
          .not("verified_at", "is", null);
        return Response.json(
          { sso: (count ?? 0) > 0 },
          { headers: { "Cache-Control": "public, max-age=60" } },
        );
      },
    },
  },
});
