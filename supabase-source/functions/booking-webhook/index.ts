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
import { createClient } from "npm:@supabase/supabase-js@2";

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

// Header first (X-Webhook-Token), timing-safe; ?token= accepted only until 2026-11-11 15:00 UTC (mirrors src/lib/webhook-token.ts).
async function sha(v: string) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v)));
}
async function safeEqual(a: string, b: string) {
  const [x, y] = await Promise.all([sha(a), sha(b)]);
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}
async function webhookTokenOk(req: Request, secret: string | undefined) {
  if (!secret) return false;
  const header =
    req.headers.get("x-webhook-token") ??
    req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ??
    "";
  if (header) return safeEqual(header, secret);
  const query = new URL(req.url).searchParams.get("token") ?? "";
  return !!query && Date.now() < Date.parse("2026-11-11T15:00:00Z") && safeEqual(query, secret);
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
