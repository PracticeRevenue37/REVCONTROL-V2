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
  if (!orgId) return undefined;
  let q = db
    .from("baa_agreements")
    .select("id,baa_version,signer_name,signer_title,signed_ip,signed_at")
    .eq("org_id", orgId);
  // The queued agreement, so a re-acceptance never attaches an older version.
  q =
    typeof agreementId === "string"
      ? q.eq("id", agreementId)
      : q.order("signed_at", { ascending: false }).limit(1);
  const { data: a } = await q.maybeSingle();
  if (!a) return undefined;
  const { data: org } = await db
    .from("organizations")
    .select("name,timezone")
    .eq("id", orgId)
    .maybeSingle();
  const { baaPdf } = await import("./email-delivery.server");
  const { acceptanceDetails } = await import("./baa-download.server");
  const content = await baaPdf({
    details: await acceptanceDetails(db, a.id, a.baa_version),
    practice: org?.name ?? "Practice",
    signer: a.signer_name,
    title: a.signer_title,
    version: a.baa_version,
    signedAt: a.signed_at,
    ip: a.signed_ip ? String(a.signed_ip) : null,
    agreementId: a.id,
    timezone: org?.timezone ?? null,
  });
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
        attachments = await baaAttachment(db, row.org_id, (row.data as { agreement_id?: unknown } | null)?.agreement_id);
      } catch {
        log(row.id, row.template, "BAA_PDF_FAILED");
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
