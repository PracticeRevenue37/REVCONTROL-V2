import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

// Browser error reports. The server scrubs again and forwards to Sentry with the server-only SENTRY_DSN.
// Abuse limits: bodies over 8 KB are refused; at most 30 reports per minute per IP (shared database bucket).
export const CLIENT_ERROR_MAX_BYTES = 8 * 1024;
export const CLIENT_ERROR_PER_MINUTE = 30;

const Body = z.object({
  message: z.string().max(1000),
  type: z.string().max(100).optional(),
  stack: z.string().max(6000).optional(),
  url: z.string().max(500).optional(),
});

export const Route = createFileRoute("/api/public/client-error")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const declared = Number(request.headers.get("content-length") ?? "0");
        if (declared > CLIENT_ERROR_MAX_BYTES) return new Response(null, { status: 413 });
        const text = await request.text();
        if (new TextEncoder().encode(text).length > CLIENT_ERROR_MAX_BYTES)
          return new Response(null, { status: 413 });

        const { securityHash, requestIp } = await import("@/backend/fns/_shared/security.server");
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        try {
          const ipHash = await securityHash(`ip:${requestIp(request)}`);
          const { data: allowed, error } = await supabaseAdmin.rpc("security_take_rate", {
            p_bucket: `client_error:ip:${ipHash}`,
            p_limit: CLIENT_ERROR_PER_MINUTE,
            p_window: 60,
          });
          if (error) return new Response(null, { status: 503 });
          if (allowed !== true)
            return new Response(null, { status: 429, headers: { "Retry-After": "60" } });
        } catch {
          return new Response(null, { status: 503 }); // fail closed: never forward without the limit
        }

        let parsed;
        try {
          parsed = Body.safeParse(JSON.parse(text));
        } catch {
          return new Response(null, { status: 400 });
        }
        if (!parsed.success) return new Response(null, { status: 400 });
        const { captureError, roleFromRequest, trackingOnAppDisabled } =
          await import("@/backend/fns/_shared/observability.server");
        const { isPrivateAppPath } = await import("@/lib/tracking");
        const role = roleFromRequest(request);
        if (trackingOnAppDisabled() && (isPrivateAppPath(parsed.data.url) || role !== "anonymous")) {
          return new Response(null, { status: 204 });
        }
        await captureError({
          ...parsed.data,
          source: "browser",
          tags: { role },
        });
        return new Response(null, { status: 204 });
      },
    },
  },
});
