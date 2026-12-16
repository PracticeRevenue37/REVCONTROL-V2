import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { callSubmissionSchema, validateCallRequest, CALL_CONFIRMATION } from "@/lib/call-requests";
import { bookingRequestSchema, BOOKING_ERRORS, type BookingRequest } from "@/lib/booking/schema";
import { authenticatedSecurity } from "./_shared/security.server";

const json = (body: unknown, status = 200) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });

type Auth = NonNullable<Awaited<ReturnType<typeof authenticatedSecurity>>>;

function failure(code: string | undefined) {
  if (code === "P0429") return json({ error: BOOKING_ERRORS.full }, 429);
  if (code === "P0409") return json({ error: BOOKING_ERRORS.taken }, 409);
  if (code === "P0410")
    return json({ error: "You already have an upcoming call. Please reschedule it instead." }, 409);
  if (code === "P0404") return json({ error: "That call could not be found." }, 404);
  if (code === "P0403" || code === "PGRST202" || code === "42883")
    return json({ error: BOOKING_ERRORS.off }, 503);
  return json({ error: BOOKING_ERRORS.generic }, 503);
}

/** Booking actions run with the service client only after the session was verified; ownership is enforced in SQL. */
async function bookingAction(db: SupabaseClient, auth: Auth, input: BookingRequest) {
  const org = auth.ctx.org_id ?? null;
  const dispatch = async (id: string) => {
    // The durable outbox keeps the emails retryable when delivery fails.
    try {
      const { processOutbox } = await import("./send-email.server");
      await processOutbox(db, undefined, id);
    } catch {
      console.warn("BOOKING_DELIVERY_DEFERRED");
    }
  };
  switch (input.action) {
    case "availability": {
      const { data, error } = await db.rpc("booking_availability", {
        p_from: input.from,
        p_to: input.to,
        p_org: org,
      });
      if (error || !data) return failure(error?.code);
      return json({ ok: true, slots: (data as { slots?: string[] }).slots ?? [] });
    }
    case "mine": {
      const since = new Date(Date.now() - 30 * 60_000).toISOString();
      const owner = org ? `org_id.eq.${org}` : `user_id.eq.${auth.user.id}`;
      const { data, error } = await db
        .from("call_requests")
        .select("id,slot_start,status,topic,meeting_link,practice_name,name,phone")
        .eq("status", "Booked")
        .gt("slot_start", since)
        .or(owner)
        .order("slot_start")
        .limit(1);
      if (error) return failure(error.code);
      const call = (data?.[0] as { meeting_link: string | null } | undefined) ?? null;
      if (call && !call.meeting_link) {
        const s = await db.from("booking_settings").select("meeting_link").maybeSingle();
        call.meeting_link = s.data?.meeting_link || null;
      }
      return json({ ok: true, call });
    }
    case "book": {
      const { data, error } = await db.rpc("call_book", {
        p: { ...input.contact, submission_key: input.submission_key },
        p_org: org,
        p_user: auth.user.id,
      });
      if (error || !data) return failure(error?.code);
      await dispatch(String(data));
      return json({ ok: true, id: data });
    }
    case "reschedule": {
      const { data, error } = await db.rpc("call_reschedule", {
        p_id: input.id,
        p: { slot: input.slot, submission_key: input.submission_key },
        p_org: org,
        p_user: auth.user.id,
      });
      if (error || !data) return failure(error?.code);
      await dispatch(String(data));
      return json({ ok: true, id: data });
    }
    case "cancel": {
      const { data, error } = await db.rpc("call_cancel", {
        p_id: input.id,
        p_org: org,
        p_user: auth.user.id,
      });
      if (error || !data) return failure(error?.code);
      await dispatch(String(data));
      return json({ ok: true, id: data });
    }
  }
}

export function getHandler() {
  return async (req: Request) => {
    if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
    if (req.headers.get("origin") !== new URL(req.url).origin)
      return json({ error: "Please submit from the booking form." }, 403);
    const auth = await authenticatedSecurity(req);
    if (!auth) return json({ error: "Please sign in again." }, 401);
    const text = await req.text();
    if (text.length > 12000) return json({ error: "Request too large" }, 413);
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      return json({ error: "Check your business contact details and preferred time." }, 400);
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db: SupabaseClient = supabaseAdmin;
    if (raw && typeof raw === "object" && "action" in raw) {
      const parsed = bookingRequestSchema.safeParse(raw);
      if (!parsed.success)
        return json({ error: "Check your contact details and the time you chose." }, 400);
      return bookingAction(db, auth, parsed.data);
    }
    let input: z.infer<typeof callSubmissionSchema>;
    try {
      input = callSubmissionSchema.parse(raw);
      input.contact = validateCallRequest(input.contact);
    } catch {
      return json({ error: "Check your business contact details and preferred time." }, 400);
    }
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
