import { z } from "zod";
import { authenticatedSecurity, safeSecurityError, takeRate } from "./_shared/security.server";
import {
  ENTERPRISE_AVAILABLE,
  API_SCOPES,
  brandSchema,
  canCreateOrganizationKey,
  validatedBrand,
} from "@/lib/enterprise";
import { fixedCallCode } from "@/lib/call-errors";

export async function digestCredential(value: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), (n) => n.toString(16).padStart(2, "0")).join("");
}
const randomCredential = () =>
  `rvl_${Array.from(crypto.getRandomValues(new Uint8Array(32)), (n) => n.toString(16).padStart(2, "0")).join("")}`;
const schema = z.object({
  action: z.enum(["overview", "configure", "keys", "key-create", "key-revoke", "sso", "webhooks"]),
  org_id: z.string().uuid().optional(),
  data: z.record(z.string(), z.unknown()).optional(),
});
const json = (value: unknown, status = 200) =>
  Response.json(value, { status, headers: { "Cache-Control": "no-store" } });
const failure = (status: number, stage: "input" | "query" | "server", code: string) =>
  json(
    {
      error:
        status === 400
          ? "Check the request and try again."
          : "Service unavailable. Please try again later.",
      code,
      stage,
    },
    status,
  );
export async function handleEnterprise(request: Request) {
  if (!ENTERPRISE_AVAILABLE) return json({ error: "Groups & partners is unavailable.", code: "ENTERPRISE_DISABLED" }, 503);
  try {
    const auth = await authenticatedSecurity(request);
    if (!auth) return safeSecurityError(401);
    if (!(await takeRate(`enterprise:${auth.user.id}`, 60, 60))) return safeSecurityError(429);
    let input: unknown;
    try {
      input = await request.json();
    } catch {
      return failure(400, "input", "BAD_INPUT");
    }
    const b = schema.parse(input);
    if (b.action === "overview") {
      const { data, error } = await auth.db
        .from("enterprise_accounts")
        .select("id,name,kind")
        .order("name");
      if (error) return failure(503, "query", fixedCallCode(error, "DEPENDENCY_UNAVAILABLE"));
      return json({ accounts: data });
    }
    if (b.action === "configure") {
      const d = b.data ?? {},
        action = z.enum(["create", "member", "link", "brand"]).parse(d.action);
      if (action === "brand") {
        const brand = brandSchema.parse(d);
        if (!validatedBrand(brand))
          return json({ error: "Choose a darker primary color for readable white text." }, 400);
        if (brand.logo_data) {
          const bytes = Uint8Array.from(atob(brand.logo_data.split(",")[1] ?? ""), (c) =>
            c.charCodeAt(0),
          );
          const { PDFDocument } = await import("pdf-lib");
          await (await PDFDocument.create()).embedPng(bytes);
        }
      }
      const { data, error } = await auth.db.rpc("enterprise_configure", {
        p_action: action,
        p_data: d,
      });
      if (error) return failure(503, "query", fixedCallCode(error, "DEPENDENCY_UNAVAILABLE"));
      return json(data);
    }
    const org = b.org_id;
    if (!org) return safeSecurityError(400);
    const { data: allowed, error: permissionError } = await auth.db.rpc("enterprise_manage_org", {
      p_org: org,
    });
    if (permissionError)
      return failure(503, "query", fixedCallCode(permissionError, "DEPENDENCY_UNAVAILABLE"));
    if (!allowed) return safeSecurityError();
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    if (b.action === "keys") {
      const { data, error } = await db
        .from("organization_api_keys")
        .select("id,name,scopes,created_at,expires_at,revoked_at")
        .eq("org_id", org)
        .order("created_at", { ascending: false });
      return error
        ? failure(503, "query", fixedCallCode(error, "DEPENDENCY_UNAVAILABLE"))
        : json({ keys: data });
    }
    if (b.action === "webhooks") {
      const { data, error } = await db
        .from("enterprise_webhooks")
        .select("id,url,events,active")
        .eq("org_id", org);
      return error
        ? failure(503, "query", fixedCallCode(error, "DEPENDENCY_UNAVAILABLE"))
        : json({
            subscriptions: data,
            available: false,
            reason:
              "Webhook delivery is unavailable until a DNS-safe outbound relay and signing encryption are configured.",
          });
    }
    if (b.action === "sso") {
      const { data, error } = await db
        .from("organization_sso")
        .select("provider_id,domain,sso_only,verified_at")
        .eq("org_id", org)
        .maybeSingle();
      return error
        ? failure(503, "query", fixedCallCode(error, "DEPENDENCY_UNAVAILABLE"))
        : json({
            sso: data,
            sso_only_available: false,
            reason:
              "SSO only requires verified current-session provider identity; it cannot be enabled yet.",
          });
    }
    const step = await auth.db.rpc("security_require_step_up");
    if (step.error) return safeSecurityError();
    if (b.action === "key-revoke") {
      const id = z.string().uuid().parse(b.data?.id);
      const result = await db.rpc("enterprise_key_revoke", {
        p_org: org,
        p_key: id,
        p_actor: auth.user.id,
      });
      return result.error
        ? failure(503, "query", fixedCallCode(result.error, "DEPENDENCY_UNAVAILABLE"))
        : json({ ok: true });
    }
    const claims = await auth.db.auth.getClaims(auth.token);
    if (claims.error || !canCreateOrganizationKey(claims.data?.claims?.aal))
      return json(
        { error: "Complete two-step sign-in before creating an API key.", code: "MFA_REQUIRED" },
        403,
      );
    const d = z
      .object({
        name: z.string().trim().min(1).max(80),
        scopes: z.array(z.enum(API_SCOPES)).min(1).max(3),
        days: z.number().int().min(1).max(365),
        replace_id: z.string().uuid().optional(),
      })
      .parse(b.data);
    const credential = randomCredential();
    const { data: id, error } = await db.rpc("enterprise_key_write", {
      p_org: org,
      p_name: d.name,
      p_hash: await digestCredential(credential),
      p_scopes: d.scopes,
      p_expires: new Date(Date.now() + d.days * 86400000).toISOString(),
      ...(d.replace_id ? { p_replace: d.replace_id } : {}),
      p_actor: auth.user.id,
    });
    if (error) return failure(503, "query", fixedCallCode(error, "DEPENDENCY_UNAVAILABLE"));
    return json({ id, key: credential });
  } catch (error) {
    return error instanceof z.ZodError
      ? failure(400, "input", "BAD_INPUT")
      : failure(500, "server", "INTERNAL_ERROR");
  }
}
export const getHandler = () => handleEnterprise;
