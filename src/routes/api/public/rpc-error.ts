import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

// Browser reports a failed database/service call: fixed code + function name only.
// The caller must be signed in; the org id is looked up server-side, never taken from the body.
const Body = z.object({
  source: z.enum(["rpc", "service", "test"]),
  fn: z.string().regex(/^[a-z0-9_-]{1,64}$/),
  code: z.string().regex(/^[A-Za-z0-9_]{1,40}$/),
  stage: z.enum(["rpc", "transport", "response", "input", "query", "server"]).optional(),
});

export const Route = createFileRoute("/api/public/rpc-error")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const text = await request.text();
        if (text.length > 1024) return new Response(null, { status: 413 });
        const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
        if (!token) return new Response(null, { status: 401 });
        let parsed;
        try {
          parsed = Body.safeParse(JSON.parse(text));
        } catch {
          return new Response(null, { status: 400 });
        }
        if (!parsed.success) return new Response(null, { status: 400 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: u } = await supabaseAdmin.auth.getUser(token);
        if (!u.user) return new Response(null, { status: 401 });
        const { data: allowed } = await supabaseAdmin.rpc("security_take_rate", {
          p_bucket: `rpc_error:user:${u.user.id}`,
          p_limit: 60,
          p_window: 60,
        });
        if (allowed !== true)
          return new Response(null, { status: 429, headers: { "Retry-After": "60" } });
        const { data: p } = await supabaseAdmin
          .from("profiles")
          .select("org_id")
          .eq("id", u.user.id)
          .maybeSingle();
        const { recordServerError } = await import("@/backend/fns/_shared/observability.server");
        await recordServerError({
          source: parsed.data.source,
          fn: `${parsed.data.fn}/${parsed.data.stage ?? "rpc"}`,
          code: parsed.data.code,
          orgId: p?.org_id ?? null,
        });
        return new Response(null, { status: 204 });
      },
    },
  },
});
