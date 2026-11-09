import { authenticatedSecurity } from "./_shared/security.server";
import { baaPdf } from "./email-delivery.server";
import { OPEN_LINK_SECONDS } from "@/lib/file-security";

const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const UUID = /^[0-9a-f-]{36}$/i;

/**
 * Signed BAA PDF in the practice's private folder.
 * - action "store": owner, right after signing — saves the PDF and queues the signer's copy of the BAA email.
 * - action "download" (default): owner or admin, fresh step-up — logs then returns a 60-second link opened immediately.
 */
export async function handleBaaDownload(request: Request): Promise<Response> {
  if (request.method !== "POST") return reply({ error: "Method not allowed." }, 405);
  const auth = await authenticatedSecurity(request);
  if (!auth) return reply({ error: "Please sign in again." }, 401);
  const role = auth.ctx.role ?? "";
  const isAdmin = role === "admin";
  // Role and organisation are read live on every request, so removed users are refused at once.
  if (!isAdmin && (role !== "practice_owner" || !auth.ctx.org_id))
    return reply({ error: "Access removed" }, 403);
  const body = await request.json().catch(() => null);
  const action = body?.action === "store" ? "store" : "download";
  if (action === "store" && isAdmin) return reply({ error: "Not allowed." }, 403);
  const orgId: string = isAdmin ? body?.org_id : auth.ctx.org_id;
  if (typeof orgId !== "string" || !UUID.test(orgId))
    return reply({ error: "Invalid request." }, 400);
  const agreementId = body?.agreement_id;
  if (agreementId !== undefined && (typeof agreementId !== "string" || !UUID.test(agreementId)))
    return reply({ error: "Invalid request." }, 400);
  if (!isAdmin && !agreementId) return reply({ error: "Invalid request." }, 400);
  if (action === "download") {
    const stepUp = await auth.db.rpc("security_require_step_up");
    if (stepUp.error) return reply({ error: "Please verify your identity again." }, 403);
  }
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  // Practice owners read through their own session (RLS); admins were verified by role above.
  const reader = isAdmin ? supabaseAdmin : auth.db;
  let q = reader
    .from("baa_agreements")
    .select("id,org_id,signer_id,signer_name,signer_title,baa_version,signed_at,signed_ip")
    .eq("org_id", orgId);
  q = agreementId ? q.eq("id", agreementId) : q.order("signed_at", { ascending: false }).limit(1);
  const { data: agreement, error } = await q.maybeSingle();
  if (error || !agreement)
    return reply(
      { error: isAdmin ? "Agreement not found." : "Access removed" },
      isAdmin ? 404 : 403,
    );
  const { data: org, error: orgError } = await reader
    .from("organizations")
    .select("name,timezone")
    .eq("id", orgId)
    .maybeSingle();
  if (orgError || !org) return reply({ error: "Download unavailable." }, 503);
  const bucket = await supabaseAdmin.storage.getBucket("uploads");
  if (bucket.error || !bucket.data || bucket.data.public !== false)
    return reply({ error: "Download unavailable." }, 503);
  const base64 = await baaPdf({
    practice: org.name,
    signer: agreement.signer_name,
    title: agreement.signer_title,
    version: agreement.baa_version,
    signedAt: agreement.signed_at,
    ip: agreement.signed_ip ? String(agreement.signed_ip) : null,
    agreementId: agreement.id,
    timezone: (org as { timezone?: string | null }).timezone ?? null,
  });
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const path = `${orgId}/baa/${agreement.id}.pdf`;
  const storage = supabaseAdmin.storage.from("uploads");
  const uploaded = await storage.upload(path, bytes, {
    contentType: "application/pdf",
    upsert: true,
  });
  if (uploaded.error) return reply({ error: "Download unavailable." }, 503);
  const logged = await supabaseAdmin
    .from("audit_log")
    .insert({
      actor_id: auth.user.id,
      org_id: orgId,
      action: action === "store" ? "store_baa_pdf" : "download_baa",
      entity: "baa_agreements",
      entity_id: agreement.id,
    });
  if (logged.error) return reply({ error: "Download unavailable." }, 503);

  if (action === "store") {
    // The owner copy is queued by the database on signing; add the signer only when it is someone else.
    const signerId = (agreement as { signer_id?: string }).signer_id;
    const signer = signerId
      ? ((await supabaseAdmin.auth.admin.getUserById(signerId)).data.user?.email ?? null)
      : null;
    const { data: owner } = await supabaseAdmin.rpc("owner_email", { p_org: orgId } as never);
    const to = baaRecipients(signer, owner as string | null);
    for (const email of to.filter((e) => e !== (owner as string | null)?.toLowerCase())) {
      await supabaseAdmin.rpc("queue_email", {
        p_org: orgId,
        p_template: "baa_signed",
        p_data: { path: "/app/baa" },
        p_dedupe: `baa:${agreement.id}:signer`,
        p_to: email,
      } as never);
    }
    return reply({ ok: true, stored: true });
  }
  const signed = await storage.createSignedUrl(path, OPEN_LINK_SECONDS, {
    download: "Signed-BAA.pdf",
  });
  if (signed.error || !signed.data?.signedUrl)
    return reply({ error: "Download unavailable." }, 503);
  return reply({ url: signed.data.signedUrl, expires_in: OPEN_LINK_SECONDS });
}

/** Unique BAA email recipients: signer and practice owner, once each (case-insensitive). */
export function baaRecipients(
  signer: string | null | undefined,
  owner: string | null | undefined,
): string[] {
  return [
    ...new Set([signer, owner].filter((e): e is string => !!e).map((e) => e.trim().toLowerCase())),
  ];
}

export const getHandler = () => handleBaaDownload;
