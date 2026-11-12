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
import { ENTERPRISE_AVAILABLE, validatedBrand, type PartnerBrand } from "@/lib/enterprise";
import { BaaPdfError, storedBaaPdf } from "./baa-pdf.server";

export function render(
  t: Outbox,
  base: string,
  brand?: PartnerBrand | null,
): { subject: string; html: string; text: string } {
  // Only whitelisted, non-PHI fields reach the templates.
  const d = t.data ?? {};
  const pick = {
    practice: d.practice,
    role: d.role,
    status: d.status,
    inviter: d.inviter,
    file_label: d.file_label,
    title: d.title,
    message: d.message,
  };
  return renderEmail(t.template, t.template === "baa_signed" ? {} : pick, base, brand);
}

/** Signed BAA PDF for the confirmation email (user-requested proof copy). Contains no patient data. */
async function baaAttachment(
  db: SupabaseClient,
  orgId: string | null | undefined,
  agreementId?: unknown,
) {
  if (
    !orgId ||
    typeof agreementId !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(agreementId)
  )
    throw new BaaPdfError("BAA_AGREEMENT_MISSING");
  const { data: a, error } = await db
    .from("baa_agreements")
    .select("id,pdf_path,signed_at")
    .eq("org_id", orgId)
    .eq("id", agreementId)
    .maybeSingle();
  if (error) throw new BaaPdfError("BAA_PDF_READ_FAILED");
  if (!a || a.id !== agreementId || !a.signed_at) throw new BaaPdfError("BAA_AGREEMENT_MISSING");
  if (!a.pdf_path) throw new BaaPdfError("BAA_PDF_LOAD_FAILED");
  const bytes = await storedBaaPdf(db, orgId, agreementId, a.pdf_path);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  const content = btoa(binary);
  return [{ filename: "Signed-BAA.pdf", contentBase64: content, contentType: "application/pdf" }];
}

export async function processOutbox(db: SupabaseClient) {
  const { deliver, providerConfigured, emailProvider } = await import("./email-delivery.server");
  const { data: rows } = await db
    .from("email_outbox")
    .select("id,to_email,template,data,attempts,dedupe_key,org_id")
    .in("status", ["pending", "failed"])
    .lt("attempts", 3)
    .or(`send_after.is.null,send_after.lte.${new Date().toISOString()}`)
    .order("id")
    .limit(50);
  const base = (Deno.env.get("APP_BASE_URL") ?? "").replace(/\/$/, "");
  const out = { provider: emailProvider(), sent: 0, skipped: 0, failed: 0 };
  // Log line carries only ids, template and a fixed code — never addresses or content.
  const log = (id: number, template: string, code: string) =>
    console.log(JSON.stringify({ email: id, template, code }));
  for (const row of (rows ?? []) as (Outbox & {
    dedupe_key?: string | null;
    org_id?: string | null;
  })[]) {
    if (!providerConfigured()) {
      await db
        .from("email_outbox")
        .update({ status: "skipped", error: "EMAIL_NOT_CONFIGURED" })
        .eq("id", row.id);
      log(row.id, row.template, "EMAIL_NOT_CONFIGURED");
      out.skipped++;
      continue;
    }
    let brand: PartnerBrand | null = null;
    if (ENTERPRISE_AVAILABLE && row.org_id) {
      const resolved = await db.rpc("enterprise_brand", { p_org: row.org_id });
      if (resolved.error) {
        log(row.id, row.template, "BRAND_READ_FAILED");
        out.failed++;
        continue;
      }
      brand = validatedBrand(resolved.data);
    }
    const { subject, html, text } = render(
      row,
      brand?.custom_domain ? `https://${brand.custom_domain}` : base,
      brand,
    );
    let attachments;
    if (row.template === "baa_signed") {
      try {
        attachments = await baaAttachment(
          db,
          row.org_id,
          (row.data as { agreement_id?: unknown } | null)?.agreement_id,
        );
      } catch (error) {
        const code = error instanceof BaaPdfError ? error.message : "BAA_PDF_READ_FAILED";
        const failed = await db
          .from("email_outbox")
          .update({ status: "failed", attempts: row.attempts + 1, error: code })
          .eq("id", row.id);
        log(row.id, row.template, failed.error ? "BAA_FAILURE_RECORD_FAILED" : code);
        try {
          const { sendAlert } = await import("./_shared/alerts.server");
          const alerted = await sendAlert(
            db,
            "email_delivery_low",
            `BAA email ${row.id} was not sent: ${code}. Verify the stored signed PDF before retrying.`,
            `baa-pdf:${row.id}`,
          );
          if (alerted === "failed") log(row.id, row.template, "BAA_ALERT_FAILED");
        } catch {
          log(row.id, row.template, "BAA_ALERT_FAILED");
        }
        out.failed++;
        continue;
      }
    }
    const r = await deliver({
      to: row.to_email,
      subject,
      html,
      text,
      ...(attachments ? { attachments } : {}),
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
        .update({ status: "failed", attempts: row.attempts + 1, error: r.code })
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
