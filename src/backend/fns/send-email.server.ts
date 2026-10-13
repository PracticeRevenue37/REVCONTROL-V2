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

type Outbox = { id: number; to_email: string; template: string; data: Record<string, string>; attempts: number };

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

export function render(t: Outbox, base: string): { subject: string; html: string } {
  const d = t.data ?? {};
  const link = `${base}${d.path ?? "/app"}`;
  const button = (label: string) =>
    `<p><a href="${esc(link)}" style="background:#0f766e;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none">${label}</a></p>`;
  const wrap = (title: string, body: string) => ({ subject: title,
    html: `<div style="font-family:Arial,sans-serif;max-width:560px;color:#1f2937"><h2>${esc(title)}</h2>${body}
      <p style="color:#6b7280;font-size:12px">You receive this because you use the free revenue audit for ${esc(d.practice)}.
      For your privacy this email never contains patient information.</p></div>` });
  switch (t.template) {
    case "security_lockout": return { subject: "Review your account security", html: `<p><a href="${esc(`${base}/reset`)}">Review your account and reset your password</a></p>` };
    case "welcome": return wrap("Welcome - let's set up your free audit",
      `<p>Your account for ${esc(d.practice)} is ready. Next: practice profile, BAA, then upload your reports.</p>${button("Continue setup")}`);
    case "baa_signed": return wrap("Your Business Associate Agreement is signed",
      `<p>${esc(d.signer)} signed BAA version ${esc(d.version)}. You can view and print a copy any time in the portal.</p>${button("View the BAA")}`);
    case "upload_problem": return wrap("One of your uploads needs attention",
      `<p>We could not finish reading a file you uploaded${d.status === "needs_mapping" ? " - a few columns need to be matched" : ""}.</p>${button("Fix the upload")}`);
    case "report_ready": return wrap("Your revenue audit report is ready", `<p>Your free audit report is ready to view in the portal.</p>${button("Open my report")}`);
    case "tier2_report_ready": return wrap("Your documentation audit report is ready", `<p>The coder-verified documentation audit is ready.</p>${button("Open my report")}`);
    case "sample_ready": return wrap("Your chart note list is ready",
      `<p>We picked the encounters for the documentation audit. Please upload the chart notes for each one.</p>${button("See the list")}`);
    case "reminder_upload": return wrap("Your free audit is waiting for your reports",
      `<p>You're one step away: upload your payment, charge and A/R reports and we'll build your audit report.</p>${button("Upload reports")}`);
    case "reaudit_due": return wrap("Time for your 90-day re-audit",
      `<p>It has been 90 days since your documentation audit. A re-audit shows how much has improved.</p>${button("Start the re-audit")}`);
    case "invite": return wrap(`You're invited to ${d.practice ?? "a practice"} on the audit portal`,
      `<p>You have been invited to join ${esc(d.practice)} as a ${d.role === "practice_owner" ? "practice owner" : "team member"}. The link is valid for 7 days.</p>${button("Accept invitation")}`);
    case "admin_alert": return wrap(`Admin alert: ${d.title ?? "action needed"}`, `<p>${esc(d.message)}</p>${button("Open admin")}`);
    default: return wrap("Update from your audit portal", button("Open the portal"));
  }
}

export async function processOutbox(db: SupabaseClient) {
  const { deliver, providerConfigured, emailProvider, baaPdf } = await import("./email-delivery.server");
  const { data: rows } = await db.from("email_outbox").select("id,to_email,template,data,attempts,dedupe_key,org_id")
    .in("status", ["pending", "failed"]).lt("attempts", 3).order("id").limit(50);
  const base = (Deno.env.get("APP_BASE_URL") ?? "").replace(/\/$/, "");
  const out = { provider: emailProvider(), sent: 0, skipped: 0, failed: 0 };
  // Log line carries only ids, template and a fixed code — never addresses or content.
  const log = (id: number, template: string, code: string) => console.log(JSON.stringify({ email: id, template, code }));
  for (const row of (rows ?? []) as (Outbox & { dedupe_key?: string | null })[]) {
    if (!providerConfigured()) {
      await db.from("email_outbox").update({ status: "skipped", error: "EMAIL_NOT_CONFIGURED" }).eq("id", row.id);
      log(row.id, row.template, "EMAIL_NOT_CONFIGURED"); out.skipped++; continue;
    }
    const { subject, html } = render(row, base);
    const attachments = [];
    if (row.template === "baa_signed" && row.dedupe_key?.startsWith("baa:")) {
      const { data: b } = await db.from("baa_agreements").select("signer_name,signer_title,baa_version,signed_at,signed_ip")
        .eq("id", row.dedupe_key.slice(4)).maybeSingle();
      if (b) {
        try {
          attachments.push({ filename: `BAA-${b.baa_version}.pdf`, contentType: "application/pdf",
            contentBase64: await baaPdf({ practice: row.data?.practice ?? "", signer: b.signer_name, title: b.signer_title,
              version: b.baa_version, signedAt: String(b.signed_at), ip: b.signed_ip ? String(b.signed_ip) : null }) });
        } catch { log(row.id, row.template, "PDF_FAILED"); }
      }
    }
    const r = await deliver({ to: row.to_email, subject, html, attachments });
    if (r.ok) {
      await db.from("email_outbox").update({ status: "sent", sent_at: new Date().toISOString(), attempts: row.attempts + 1, error: null }).eq("id", row.id);
      log(row.id, row.template, "SENT"); out.sent++;
    } else {
      await db.from("email_outbox").update({ status: "failed", attempts: row.attempts + 1, error: r.code }).eq("id", row.id);
      log(row.id, row.template, r.code); out.failed++;
    }
  }
  return out;
}

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
               "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

async function handler(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const url = Deno.env.get("SUPABASE_URL")!, serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (token !== serviceKey) {
    const userDb = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: `Bearer ${token}` } } });
    const { data: isAdmin } = await userDb.rpc("is_admin");
    if (!isAdmin) return json({ error: "Not allowed" }, 403);
  }
  return json(await processOutbox(createClient(url, serviceKey, { auth: { persistSession: false } })));
}

if (!Deno.env.get("SEND_EMAIL_TEST")) Deno.serve(handler);
