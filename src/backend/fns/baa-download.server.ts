import { authenticatedSecurity } from "./_shared/security.server";
import { baaPdf } from "./email-delivery.server";
import { OPEN_LINK_SECONDS } from "@/lib/file-security";
import { BAA_20261110_VERSION } from "@/data/baa/2026-11-10";
import { BAA_20261130_TEXT_SHA256, BAA_20261130_VERSION } from "@/data/baa/2026-11-30";
import type { SupabaseClient } from "@supabase/supabase-js";
import { pdfHash, storedBaaPdf } from "./baa-pdf.server";
import { hasFirstAndLastName, normalizeBaaSignature, validBaaRoster } from "@/lib/baa-signature";
import { isTestTaxId, isValidNpiOrTaxId } from "@/lib/npi";
import { extractClientIp } from "@/lib/client-ip";

export { extractClientIp };

const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const UUID = /^[0-9a-f-]{36}$/i;

/**
 * Signed BAA PDF in the practice's private folder.
 * - action "store": owner, right after signing — saves the PDF and queues the signer's copy of the BAA email.
 * - action "details": owner or admin — returns the signed Covered Entity fields for on-screen display.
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
  if (body?.action === "accept") return acceptCurrentBaa(request, auth, isAdmin, body);
  const action =
    body?.action === "store" ? "store" : body?.action === "details" ? "details" : "download";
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
    .select("id,org_id,signer_id,signer_name,signer_title,baa_version,signed_at,signed_ip,pdf_path")
    .eq("org_id", orgId);
  q = agreementId ? q.eq("id", agreementId) : q.order("signed_at", { ascending: false }).limit(1);
  const { data: agreement, error } = await q.maybeSingle();
  if (error || !agreement)
    return reply(
      { error: isAdmin ? "Agreement not found." : "Access removed" },
      isAdmin ? 404 : 403,
    );
  if (action === "details") {
    const details = await acceptanceDetails(supabaseAdmin, agreement.id, agreement.baa_version);
    return reply({
      entity: details?.entity ?? null,
      address: details?.address ?? null,
      npi_tin: details?.npiTin ?? null,
      signature: details?.signature ?? null,
      email: details?.email ?? null,
      signed_ip: agreement.signed_ip ? String(agreement.signed_ip) : null,
    });
  }
  const { data: org, error: orgError } = await reader
    .from("organizations")
    .select("name,timezone")
    .eq("id", orgId)
    .maybeSingle();
  if (orgError || !org) return reply({ error: "Download unavailable." }, 503);
  const bucket = await supabaseAdmin.storage.getBucket("uploads");
  if (bucket.error || !bucket.data || bucket.data.public !== false)
    return reply({ error: "Download unavailable." }, 503);
  const path = `${orgId}/baa/${agreement.id}.pdf`;
  const storage = supabaseAdmin.storage.from("uploads");
  try {
    if (agreement.pdf_path) {
      await storedBaaPdf(supabaseAdmin, orgId, agreement.id, agreement.pdf_path);
    } else {
      const base64 = await baaPdf({
        details: await acceptanceDetails(supabaseAdmin, agreement.id, agreement.baa_version),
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
      const hash = await pdfHash(bytes);
      const uploaded = await storage.upload(path, bytes, {
        contentType: "application/pdf",
        upsert: false,
      });
      if (uploaded.error) return reply({ error: "Download unavailable." }, 503);
      const snapshot = await supabaseAdmin
        .from("baa_acceptance_details")
        .update({ pdf_sha256: hash })
        .eq("agreement_id", agreement.id)
        .is("pdf_sha256", null)
        .select("agreement_id")
        .maybeSingle();
      if (snapshot.error || !snapshot.data) return reply({ error: "Download unavailable." }, 503);
      const recorded = await supabaseAdmin.rpc("baa_record_pdf", {
        p_agreement: agreement.id,
        p_path: path,
      });
      if (recorded.error) return reply({ error: "Download unavailable." }, 503);
    }
  } catch {
    return reply({ error: "Download unavailable." }, 503);
  }
  if (action === "store") return reply({ ok: true, stored: true });
  const logged = await supabaseAdmin.from("audit_log").insert({
    actor_id: auth.user.id,
    org_id: orgId,
    action: "download_baa",
    entity: "baa_agreements",
    entity_id: agreement.id,
  });
  if (logged.error) return reply({ error: "Download unavailable." }, 503);

  const signed = await storage.createSignedUrl(path, OPEN_LINK_SECONDS, {
    download: "Signed-BAA.pdf",
  });
  if (signed.error || !signed.data?.signedUrl)
    return reply({ error: "Download unavailable." }, 503);
  return reply({ url: signed.data.signedUrl, expires_in: OPEN_LINK_SECONDS });
}

/** Strips spaces/dashes; NPI is 10 digits, Tax ID 9 ("12-3456789" is accepted). */
export function normalizeNpiTin(v: unknown): string | null {
  const d = typeof v === "string" ? v.replace(/[\s-]/g, "") : "";
  return /^[0-9]{9,10}$/.test(d) ? d : null;
}

const text = (v: unknown, max: number) =>
  typeof v === "string" && v.trim().length >= 1 && v.trim().length <= max ? v.trim() : null;

/** Service-only snapshot for the signed version; null for older versions. */
export async function acceptanceDetails(
  admin: SupabaseClient,
  agreementId: string,
  version: string,
) {
  if (version !== BAA_20261110_VERSION && version !== BAA_20261130_VERSION) return null;
  const { data } = await admin
    .from("baa_acceptance_details" as never)
    .select("client_entity_name,client_address,client_npi_tin,client_signature,signer_email")
    .eq("agreement_id", agreementId)
    .maybeSingle();
  const d = data as Record<string, string> | null;
  return d
    ? {
        entity: d.client_entity_name,
        address: d.client_address,
        npiTin: d.client_npi_tin,
        signature: d.client_signature,
        email: d.signer_email,
      }
    : null;
}

/**
 * Accept the current BAA. Email comes from the verified account, IP from the hosting header,
 * version/hash are pinned here and time is set by the database; browser values are never trusted.
 */
async function acceptCurrentBaa(
  request: Request,
  auth: NonNullable<Awaited<ReturnType<typeof authenticatedSecurity>>>,
  isAdmin: boolean,
  body: Record<string, unknown>,
) {
  if (isAdmin || auth.ctx.role !== "practice_owner" || !auth.ctx.org_id)
    return reply({ error: "Only the practice owner can sign the BAA." }, 403);
  const entity = text(body.entity, 300);
  const address = text(body.address, 1000);
  const signer = text(body.signer_name, 300);
  const title = text(body.signer_title, 200) ?? "Authorized representative";
  const npiTin = normalizeNpiTin(body.npi_tin);
  const signature =
    typeof body.signature === "string" && body.signature.trim()
      ? body.signature.trim()
      : signer
        ? `/s/ ${signer}`
        : "";
  if (!entity || !address || !signer)
    return reply({ error: "Please complete every field." }, 400);
  if (!hasFirstAndLastName(signer))
    return reply({ error: "Enter your first and last name." }, 400);
  if (!npiTin) return reply({ error: "Enter a 10-digit NPI or a 9-digit Tax ID." }, 400);
  const isTestOrg = auth.ctx.is_test === true;
  if (!isValidNpiOrTaxId(npiTin, isTestOrg)) {
    return reply(
      {
        error:
          npiTin.length === 9 && isTestTaxId(npiTin)
            ? "Test Tax IDs starting with 00 are accepted for Test organizations only."
            : "Enter a valid 10-digit NPI or 9-digit Tax ID.",
      },
      400,
    );
  }
  if (!normalizeBaaSignature(signature, signer))
    return reply({ error: `Type ${signer} in the Signature box.` }, 400);
  if (body.agree !== true) return reply({ error: "Tick the box to agree." }, 400);
  const ip = extractClientIp(request);
  if (!ip)
    return reply({ error: "Signing is unavailable right now. Please try again." }, 503);
  const email = auth.user.email;
  if (!email) return reply({ error: "Your account has no email address." }, 400);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const gate = isTestOrg ? await auth.db.rpc("changes_0186_enabled", { p_org: auth.ctx.org_id } as never) : { data: false, error: null };
  if (gate.error) return reply({ error: "Signing availability could not be verified. Please try again." }, 503);
  const rosterSigning = gate.data === true;
  if (rosterSigning && (!validBaaRoster(body.signing_roster) || (body.signing_roster.staff.length === 0 && body.no_staff !== true)))
    return reply({ error: "Enter the provider and staff names, or confirm that there are no staff." }, 400);
  const { data, error } = await supabaseAdmin.rpc(
    (rosterSigning ? "baa_accept_roster_0186" : "baa_accept_v20261130") as never,
    {
      p_org: auth.ctx.org_id,
      p_actor: auth.user.id,
      p_entity: entity,
      p_address: address,
      p_npi_tin: npiTin,
      p_signer: signer,
      p_title: title,
      p_email: email,
      p_hash: BAA_20261130_TEXT_SHA256,
      p_ip: ip,
      p_agree: true,
      ...(rosterSigning ? { p_roster: body.signing_roster } : {}),
    } as never,
  );
  if (error) {
    if (error.message?.includes("BAA_ALREADY_ACCEPTED"))
      return reply({ error: "This BAA version is already signed." }, 409);
    if (error.message?.includes("BAA_INVALID_ACCEPTANCE"))
      return reply({ error: "Please check the details and try again." }, 400);
    return reply({ error: "Could not sign the BAA. Please try again." }, 403);
  }
  return reply({ agreement_id: data as unknown as string });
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
