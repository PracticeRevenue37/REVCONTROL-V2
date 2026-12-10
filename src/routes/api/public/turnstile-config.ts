import { createFileRoute } from "@tanstack/react-router";
// Returns only the PUBLIC Turnstile site key (safe to expose; it is embedded in every page using the widget).
export const Route = createFileRoute("/api/public/turnstile-config")({
  server: {
    handlers: {
      GET: async () => {
        const { turnstileEnabled } = await import("@/lib/turnstile.server");
        const { turnstileSiteKey } = await import("@/lib/turnstile-keys");
        const siteKey = turnstileEnabled() ? turnstileSiteKey() : "";
        return Response.json({ siteKey }, { headers: { "Cache-Control": "public, max-age=60" } });
      },
      // Failure counter: stores only a short code and website address (no email, no IP); rate-limited per hashed IP.
      POST: async ({ request }) => {
        const b = (await request.json().catch(() => null)) as {
          code?: unknown;
          host?: unknown;
          flow?: unknown;
        } | null;
        const code =
          typeof b?.code === "string" && /^[0-9a-z]{1,12}$/.test(b.code) ? b.code : "unknown";
        // Website address only (no path, IP or email) so unknown-domain failures can be traced.
        const host =
          typeof b?.host === "string" && /^[a-z0-9.-]{1,100}$/.test(b.host) ? b.host : "unknown";
        const flow = ["signup", "login", "reset", "invite"].includes(b?.flow as string)
          ? (b!.flow as string)
          : "unknown";
        const sec = await import("@/backend/fns/_shared/security.server");
        const ipHash = await sec.securityHash(`ip:${sec.requestIp(request)}`);
        if (!(await sec.takeRate(`turnstile_fail:${ipHash}`, 20, 3600)))
          return new Response(null, { status: 204 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        await supabaseAdmin
          .from("security_events")
          .insert({ kind: `turnstile_failed:${code}@${host}:${flow}` });
        return new Response(null, { status: 204 });
      },
    },
  },
});
