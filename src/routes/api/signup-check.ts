import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const LIMIT = 5;
const WINDOW_MS = 60 * 60 * 1000;
const FRIENDLY = "Please try again in a few minutes.";

const fail = (status = 429) => Response.json({ ok: false, error: FRIENDLY }, { status });

async function sha256(text: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

function clientIp(request: Request) {
  return (
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-real-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown"
  );
}

export const Route = createFileRoute("/api/signup-check")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = z.object({ token: z.string().max(4096).optional().nullable() }).safeParse(await request.json().catch(() => ({})));
        if (!body.success) return fail(400);
        const ip = clientIp(request);

        // 1. CAPTCHA (skipped with a warning when keys are not configured)
        const secret = process.env["TURNSTILE_SECRET_KEY"];
        if (!secret) {
          console.warn("[signup-check] TURNSTILE_SECRET_KEY not set — CAPTCHA skipped, rate limit still enforced");
        } else {
          if (!body.data.token) return fail(400);
          const form = new FormData();
          form.append("secret", secret);
          form.append("response", body.data.token);
          if (ip !== "unknown") form.append("remoteip", ip);
          const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: form }).catch(() => null);
          const v = (await r?.json().catch(() => null)) as { success?: boolean } | null;
          if (!v?.success) return fail(400);
        }

        // 2. Rate limit: 5 per IP-hash per hour
        const salt = process.env["SIGNUP_IP_SALT"];
        if (!salt) { console.error("[signup-check] SIGNUP_IP_SALT missing"); return fail(500); }
        const ipHash = await sha256(`${salt}:${ip}`);
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const db = supabaseAdmin as unknown as { from: (t: string) => any };
        const since = new Date(Date.now() - WINDOW_MS).toISOString();
        const { count, error } = await db.from("signup_attempts").select("id", { count: "exact", head: true }).eq("ip_hash", ipHash).gte("created_at", since);
        if (error) { console.error("[signup-check] count failed", error.code); return fail(500); }
        if ((count ?? 0) >= LIMIT) return fail(429);
        const ins = await db.from("signup_attempts").insert({ ip_hash: ipHash });
        if (ins.error) { console.error("[signup-check] insert failed", ins.error.code); return fail(500); }
        return Response.json({ ok: true });
      },
    },
  },
});
