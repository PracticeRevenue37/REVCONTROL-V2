// Ported from supabase-source/functions (Deno edge function) to run inside the app server.
// eslint-disable
import { localFetch as fetch, makeDeno, phiKeyBytes } from "./_shared/runtime.server";
const { Deno, getHandler } = makeDeno();
export { getHandler };

// =====================================================================
// Edge Function: booking-webhook                              (PRD 14.2)
// Receives "meeting booked" webhooks from the booking tool (Zoho Bookings,
// Calendly or Microsoft Bookings) and moves the lead to "Call booked"
// (the CRM outbox trigger then updates Zoho).
//
// Deploy with JWT verification OFF (the booking tool cannot send a Supabase JWT):
// Dashboard -> Edge Functions -> booking-webhook -> Details -> "Verify JWT" off.
// Webhook URL:  <app>/api/public/fn/booking-webhook  with header  X-Webhook-Token: <BOOKING_WEBHOOK_SECRET>  (?token= accepted until 11 Nov 2026)
// Secret: BOOKING_WEBHOOK_SECRET (any long random string)
// =====================================================================
import { createClient } from "@supabase/supabase-js";
import { webhookTokenOk } from "@/lib/webhook-token";

/** Find the invitee email and start time in any vendor's payload. */
export function extract(payload: unknown): { email: string | null; start: string | null } {
  let email: string | null = null,
    start: string | null = null;
  const walk = (v: unknown, k = "") => {
    if (v && typeof v === "object") {
      for (const [kk, vv] of Object.entries(v as Record<string, unknown>))
        walk(vv, kk.toLowerCase());
      return;
    }
    if (typeof v !== "string") return;
    if (
      !email &&
      /email/.test(k) &&
      /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v) &&
      !/organizer|owner|staff/.test(k)
    )
      email = v.toLowerCase();
    if (
      !start &&
      /^(start_time|starttime|start|start_date_time|startdatetime|scheduled_time)$/.test(k) &&
      !Number.isNaN(Date.parse(v))
    )
      start = new Date(v).toISOString();
  };
  walk(payload);
  return { email, start };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const secret = Deno.env.get("BOOKING_WEBHOOK_SECRET");
  if (!(await webhookTokenOk(req, secret))) return new Response("Forbidden", { status: 403 });
  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }
  const { email, start } = extract(payload);
  if (!email)
    return new Response(JSON.stringify({ ok: true, matched: false }), {
      headers: { "Content-Type": "application/json" },
    });

  const db = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );
  const { data: users } = await db.rpc("org_for_owner_email", { p_email: email });
  const orgId = (users as string | null) ?? null;
  if (!orgId)
    return new Response(JSON.stringify({ ok: true, matched: false }), {
      headers: { "Content-Type": "application/json" },
    });
  const { data: org } = await db
    .from("organizations")
    .select("lead_status")
    .eq("id", orgId)
    .single();
  const later = ["tier2_requested", "tier2_delivered"].includes(org?.lead_status ?? "");
  await db
    .from("organizations")
    .update({
      call_booked_at: start ?? new Date().toISOString(),
      ...(later ? {} : { lead_status: "call_booked" }),
    })
    .eq("id", orgId);
  await db
    .from("audit_log")
    .insert({ org_id: orgId, action: "call_booked", entity: "organizations", entity_id: orgId });
  return new Response(JSON.stringify({ ok: true, matched: true }), {
    headers: { "Content-Type": "application/json" },
  });
});
