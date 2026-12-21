// Ported from supabase-source/functions (Deno edge function) to run inside the app server.
// eslint-disable
import { localFetch as fetch, makeDeno, phiKeyBytes } from "./_shared/runtime.server";
const { Deno, getHandler } = makeDeno();
export { getHandler };

// =====================================================================
// Edge Function: send-email                                  (PRD 14.3)
// Sends queued rows from email_outbox through Resend. Messages contain a
// link to log in, never PHI or dollar details of the audit.
// Without RESEND_API_KEY rows are marked 'skipped' (demo mode).
//
// Secrets: RESEND_API_KEY, EMAIL_FROM (e.g. "Audit Team <audit@yourdomain.com>"), APP_BASE_URL
// Callers: service role (scheduled job, other functions) or an admin.
// =====================================================================
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

type Outbox = {
  id: number;
  to_email: string;
  template: string;
  data: Record<string, string>;
  attempts: number;
};

import { renderEmail } from "@/lib/email-templates";
import type { PartnerBrand } from "@/lib/enterprise";


function templateFields(t: Outbox): Record<string, string | undefined> {
  if (t.template === "invite") return { path: t.data?.path };
  if (/^call_(booked|rescheduled|cancelled)_(practice|team)$/.test(t.template)) {
    return {
      booking_when: t.data?.booking_when,
      booking_link: t.data?.booking_link,
      booking_practice: t.data?.booking_practice,
      booking_phone: t.data?.booking_phone,
    };
  }
  if (t.template === "support_ticket_overdue") {
    return {
      ticket_number: t.data?.ticket_number,
      ticket_subject: t.data?.ticket_subject,
      due_at: t.data?.due_at,
    };
  }
  return {};
}

export function render(
  t: Outbox,
  base: string,
  brand?: PartnerBrand | null,
): { subject: string; html: string; text: string } {
  return renderEmail(t.template, templateFields(t), base, brand);
}

export async function processOutbox(db: SupabaseClient, callRequestId?: string, bookingId?: string) {
  const { deliver, providerConfigured, emailProvider } = await import("./email-delivery.server");
  let query = db
    .from("email_outbox")
    .select("id,to_email,template,data,attempts,dedupe_key,org_id")
    .in("status", ["pending", "failed"])
    .lt("attempts", 3)
    .or(`send_after.is.null,send_after.lte.${new Date().toISOString()}`)
    .order("id");
  if (callRequestId) query = query.eq("template", "call_request_team").eq("dedupe_key", `call-team:${callRequestId}`);
  if (bookingId && /^[0-9a-f-]{36}$/i.test(bookingId))
    query = query
      .in("template", ["call_booked_practice", "call_booked_team", "call_rescheduled_practice", "call_rescheduled_team", "call_cancelled_practice", "call_cancelled_team"])
      .like("dedupe_key", `call-%:${bookingId}`);
  const { data: rows, error: outboxError } = await query.limit(50);
  if (outboxError) throw new Error("EMAIL_OUTBOX_READ_FAILED");
  const out = { provider: emailProvider(), sent: 0, skipped: 0, failed: 0 };
  // Log line carries only ids, template and a fixed code — never addresses or content.
  const log = (id: number, template: string, code: string) =>
    // eslint-disable-next-line no-console -- fixed-field JSON only (codes, counts, ids); never PHI
    console.log(JSON.stringify({ email: id, template, code }));
  for (const row of (rows ?? []) as (Outbox & {
    dedupe_key?: string | null;
    org_id?: string | null;
  })[]) {
    if (row.template === "welcome") {
      const userId = row.dedupe_key?.match(/^welcome:([0-9a-f-]{36})$/i)?.[1];
      if (!userId) {
        log(row.id, row.template, "WELCOME_ID_MISSING");
        out.failed++;
        continue;
      }
      const user = await db.auth.admin.getUserById(userId);
      if (user.error || !user.data.user) {
        log(row.id, row.template, "WELCOME_CONFIRMATION_READ_FAILED");
        out.failed++;
        continue;
      }
      // Keep the queued welcome retryable until email confirmation; never send it early.
      if (!user.data.user.email_confirmed_at) continue;
    }
    if (row.template === "reminder_upload") {
      if (!row.org_id) {
        log(row.id, row.template, "REMINDER_ORG_MISSING");
        out.failed++;
        continue;
      }
      const files = await db
        .from("files")
        .select("id", { count: "exact", head: true })
        .eq("org_id", row.org_id);
      if (files.error || files.count == null) {
        log(row.id, row.template, "REMINDER_FILES_READ_FAILED");
        out.failed++;
        continue;
      }
      if (files.count > 0) {
        const skipped = await db
          .from("email_outbox")
          .update({ status: "skipped", error: "REMINDER_UPLOAD_RECEIVED" })
          .eq("id", row.id);
        if (skipped.error) out.failed++;
        else out.skipped++;
        continue;
      }
    }
    if (!providerConfigured()) {
      await db
        .from("email_outbox")
        .update({ status: "skipped", error: "EMAIL_NOT_CONFIGURED" })
        .eq("id", row.id);
      log(row.id, row.template, "EMAIL_NOT_CONFIGURED");
      out.skipped++;
      continue;
    }
    if (row.template === "call_request_team") {
      const claimed = await db.rpc("call_request_email_claim", { p_id: row.id });
      if (claimed.error || claimed.data !== true) {
        out.failed++;
        continue;
      }
    }
    if (/^call_(booked|rescheduled|cancelled)_(practice|team)$/.test(row.template)) {
      // Read the phone from the booking row at send time; nothing about the phone is queued as free text.
      const bookingId = row.dedupe_key?.match(/:([0-9a-f-]{36})$/i)?.[1];
      const booked = bookingId ? await db.from("call_requests").select("phone").eq("id", bookingId).maybeSingle() : null;
      row.data = { ...(row.data ?? {}), booking_phone: (booked?.data as { phone?: string } | null)?.phone ?? "" };
    }
    let mail: ReturnType<typeof render>;
    try {
      mail = render(row, "https://revcontrolai.com");
    } catch {
      await db
        .from("email_outbox")
        .update({ status: "failed", attempts: row.attempts + 1, error: "EMAIL_FIELDS_INVALID" })
        .eq("id", row.id);
      out.failed++;
      continue;
    }
    const { subject, html, text } = mail;
    const r = await deliver({
      to: row.template === "call_request_team" || /^call_(booked|rescheduled|cancelled)_team$/.test(row.template) || row.template.startsWith("admin_") ? "info@revcontrolai.com" : row.to_email,
      template: row.template,
      templateData: templateFields(row),
      subject,
      html,
      text,
      idempotencyKey: `${row.template}:${row.dedupe_key?.replace(/:[^:]+@[^:]+$/, "") ?? row.id}`,
    });

    if (r.ok) {
      await db
        .from("email_outbox")
        .update({
          status: "sent",
          sent_at: new Date().toISOString(),
          attempts: row.attempts + 1,
          error: null,
        })
        .eq("id", row.id);
      log(row.id, row.template, "SENT");
      out.sent++;
    } else {
      await db
        .from("email_outbox")
        .update({ status: r.code === "RECIPIENT_SUPPRESSED" ? "skipped" : "failed", attempts: row.attempts + 1, error: r.code })
        .eq("id", row.id);
      log(row.id, row.template, r.code);
      out.failed++;
    }
  }
  return out;
}

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), {
    status: s,
    headers: { ...CORS, "Content-Type": "application/json" },
  });

async function handler(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = Deno.env.get("SUPABASE_URL")!,
    serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (token !== serviceKey) {
    const userDb = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data: isAdmin } = await userDb.rpc("is_admin");
    if (!isAdmin) return json({ error: "Not allowed" }, 403);
  }
  return json(
    await processOutbox(createClient(url, serviceKey, { auth: { persistSession: false } })),
  );
}

if (!Deno.env.get("SEND_EMAIL_TEST")) Deno.serve(handler);
