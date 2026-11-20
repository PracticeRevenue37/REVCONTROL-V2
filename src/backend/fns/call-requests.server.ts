import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { callSubmissionSchema, validateCallRequest, CALL_CONFIRMATION } from "@/lib/call-requests";
import { authenticatedSecurity } from "./_shared/security.server";

const json = (body: unknown, status = 200) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });

export function getHandler() {
  return async (req: Request) => {
    if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
    if (req.headers.get("origin") !== new URL(req.url).origin)
      return json({ error: "Please submit from the booking form." }, 403);
    const auth = await authenticatedSecurity(req);
    if (!auth) return json({ error: "Please sign in again." }, 401);
    const text = await req.text();
    if (text.length > 12000) return json({ error: "Request too large" }, 413);
    let input: z.infer<typeof callSubmissionSchema>;
    try {
      input = callSubmissionSchema.parse(JSON.parse(text));
      input.contact = validateCallRequest(input.contact);
    } catch {
      return json({ error: "Check your business contact details and preferred time." }, 400);
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db: SupabaseClient = supabaseAdmin;
    const { data, error } = await db.rpc("call_request_submit", {
      p: { ...input.contact, submission_key: input.submission_key },
      p_org: auth.ctx.org_id ?? null,
      p_user: auth.user.id,
      p_base: new URL(req.url).origin,
    });
    if (error || !data) {
      const code = error?.code;
      return json(
        {
          error:
            code === "P0429"
              ? "You've reached today's call request limit. Please try tomorrow."
              : code === "P0403"
                ? "Call requests are not open yet. Please contact our team."
                : "We couldn't save your request. Please try again.",
        },
        code === "P0429" ? 429 : 503,
      );
    }
    // Keep the durable request even when delivery fails; the existing leased outbox retries it.
    try {
      const { processOutbox } = await import("./send-email.server");
      await processOutbox(db, String(data));
    } catch {
      console.warn("CALL_REQUEST_DELIVERY_DEFERRED");
    }
    return json({ ok: true, confirmation: CALL_CONFIRMATION });
  };
}
