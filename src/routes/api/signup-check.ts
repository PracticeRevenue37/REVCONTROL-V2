import { createFileRoute } from "@tanstack/react-router";
import type { SupabaseClient } from "@supabase/supabase-js";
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
        const body = z
          .object({ token: z.string().max(4096).optional().nullable() })
          .safeParse(await request.json().catch(() => ({})));
        if (!body.success) return fail(400);
        const ip = clientIp(request);

        // 1. CAPTCHA (skipped with a warning when keys are not configured)
        const turnstile = await import("@/lib/turnstile.server");
        if (!turnstile.turnstileEnabled()) {
          console.warn(
            "[signup-check] Turnstile keys not set — CAPTCHA skipped, rate limit still enforced",
          );
        } else if (!(await turnstile.authTurnstileOk(body.data.token, ip))) {
          return fail(400);
        }
        // When the sign-in service enforces CAPTCHA, the browser's token is left unspent for it.
        const enforced = turnstile.turnstileEnabled() && (await turnstile.authCaptchaEnforced());

        // 2. Rate limit: 5 per IP-hash per hour
        const salt = process.env["SIGNUP_IP_SALT"];
        if (!salt) {
          console.error("[signup-check] SIGNUP_IP_SALT missing");
          return fail(500);
        }
        const ipHash = await sha256(`${salt}:${ip}`);
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const db = supabaseAdmin as unknown as SupabaseClient;
        const since = new Date(Date.now() - WINDOW_MS).toISOString();
        const { count, error } = await db
          .from("signup_attempts")
          .select("id", { count: "exact", head: true })
          .eq("ip_hash", ipHash)
          .gte("created_at", since);
        if (error) {
          console.error("[signup-check] count failed", error.code);
          return fail(500);
        }
        if ((count ?? 0) >= LIMIT) return fail(429);
        const ins = await db.from("signup_attempts").insert({ ip_hash: ipHash });
        if (ins.error) {
          console.error("[signup-check] insert failed", ins.error.code);
          return fail(500);
        }
        return Response.json({ ok: true, enforced });
      },
    },
  },
});
