import { z } from "zod";
import { digestCredential } from "./enterprise.server";
import { ENTERPRISE_AVAILABLE, canReadKey, type ReportSummary, validatedBrand } from "@/lib/enterprise";
import { buildEnterprisePdf } from "@/lib/enterprise-pdf";
import { takeRate } from "./_shared/security.server";

const response = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
  });
export async function handleEnterpriseApi(request: Request) {
  try {
    if (request.method !== "GET")
      return new Response(JSON.stringify({ error: "Read-only API: GET required" }), {
        status: 405,
        headers: { "Content-Type": "application/json", Allow: "GET", "Cache-Control": "no-store" },
      });
    const url = new URL(request.url),
      path = url.pathname.replace(/^\/api\/public\/v1\//, "").split("/");
    // Match the documented paths exactly; never ignore trailing resource segments.
    const known =
      (path[0] === "pdf" && path.length === 2) ||
      (path[0] === "audits" && (path.length === 1 || path.length === 2)) ||
      (path[0] === "findings" && path.length === 2) ||
      (path[0] === "reports" && path.length === 3 && path[2] === "pdf-link");
    if (!known || path.some((segment) => !segment)) return response({ error: "Not found" }, 404);
    if (!ENTERPRISE_AVAILABLE) return response({ error: "Unavailable", code: "ENTERPRISE_DISABLED" }, 503);
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    if (path[0] === "pdf") {
      const ticket = path[1];
      if (!ticket || !/^rvl_[a-f0-9]{64}$/.test(ticket))
        return response({ error: "Not found" }, 404);
      const { data: link, error } = await db
        .from("enterprise_pdf_links")
        .select("org_id,report_id,key_id,expires_at")
        .eq("token_hash", await digestCredential(ticket))
        .maybeSingle();
      if (error || !link || Date.parse(link.expires_at) <= Date.now())
        return response({ error: "Not found" }, 404);
      const { data: key } = await db
        .from("organization_api_keys")
        .select("org_id,scopes,expires_at,revoked_at")
        .eq("id", link.key_id)
        .maybeSingle();
      if (!key || !canReadKey(key, link.org_id, "reports:read"))
        return response({ error: "Not found" }, 404);
      if (!(await takeRate(`api-pdf:${link.key_id}`, 30, 60)))
        return response({ error: "Rate limit exceeded" }, 429);
      const { data: summary, error: summaryError } = await db.rpc("enterprise_report_summary", {
        p_org: link.org_id,
        p_report: link.report_id,
      });
      if (summaryError || !summary) return response({ error: "Not found" }, 404);
      const { data: rawBrand, error: brandError } = await db.rpc("enterprise_brand", {
        p_org: link.org_id,
      });
      if (brandError) return response({ error: "Unavailable" }, 503);
      const brand = validatedBrand(rawBrand),
        logo = brand?.logo_data
          ? Uint8Array.from(atob(brand.logo_data.split(",")[1] ?? ""), (c) => c.charCodeAt(0))
          : undefined;
      const logged = await db.from("audit_log").insert({
        org_id: link.org_id,
        action: "api_summary_pdf_download",
        entity: "reports",
        entity_id: link.report_id,
      });
      if (logged.error) return response({ error: "Unavailable" }, 503);
      const bytes = await buildEnterprisePdf(summary as ReportSummary, brand, logo);
      return new Response(new Uint8Array(bytes), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": 'attachment; filename="audit-summary.pdf"',
          "Cache-Control": "no-store",
          "Referrer-Policy": "no-referrer",
        },
      });
    }
    const raw = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
    if (!raw || !/^rvl_[a-f0-9]{64}$/.test(raw))
      return response({ error: "Invalid API credential" }, 401);
    const { data: key, error } = await db
      .from("organization_api_keys")
      .select("id,org_id,scopes,expires_at,revoked_at")
      .eq("key_hash", await digestCredential(raw))
      .maybeSingle();
    if (error || !key || key.revoked_at || Date.parse(key.expires_at) <= Date.now())
      return response({ error: "Invalid API credential" }, 401);
    const requested = url.searchParams.get("organization_id");
    if (requested && requested !== key.org_id) return response({ error: "Forbidden" }, 403);
    const resource = path[0],
      id = path[1];
    const scope =
      resource === "audits"
        ? "audits:read"
        : resource === "findings"
          ? "findings:read"
          : resource === "reports"
            ? "reports:read"
            : "";
    if (!canReadKey(key, key.org_id, scope)) return response({ error: "Forbidden" }, 403);
    if (!(await takeRate(`enterprise-api:${key.id}`, 60, 60)))
      return response({ error: "Rate limit exceeded" }, 429);
    if (resource === "audits" && !id) {
      const limit = z.coerce
        .number()
        .int()
        .min(1)
        .max(100)
        .parse(url.searchParams.get("limit") ?? 25);
      const offset = z.coerce
        .number()
        .int()
        .min(0)
        .max(100000)
        .parse(url.searchParams.get("offset") ?? 0);
      // Never send audit_runs.totals or raw reports.payload across the API boundary.
      const { data: reports, error: readError } = await db
        .from("reports")
        .select("id")
        .eq("org_id", key.org_id)
        .not("published_at", "is", null)
        .is("unpublished_at", null)
        .is("hold_reason", null)
        .order("published_at", { ascending: false })
        .order("id")
        .range(offset, offset + limit - 1);
      if (readError) return response({ error: "Unavailable" }, 503);
      const summaries = await Promise.all(
        (reports ?? []).map(async (r) => {
          const result = await db.rpc("enterprise_report_summary", {
            p_org: key.org_id,
            p_report: r.id,
          });
          if (result.error) throw new Error("SUMMARY_READ");
          return result.data;
        }),
      );
      return response({
        data: summaries.filter(Boolean),
        limit,
        offset,
        next_offset: reports?.length === limit ? offset + limit : null,
      });
    }
    const report = z.string().uuid().parse(id);
    const { data: summary, error: summaryError } = await db.rpc("enterprise_report_summary", {
      p_org: key.org_id,
      p_report: report,
    });
    if (summaryError) return response({ error: "Unavailable" }, 503);
    if (!summary) return response({ error: "Not found" }, 404);
    const value = summary as ReportSummary;
    if (resource === "findings") {
      const { data, error: findError } = await db.rpc("enterprise_findings_summary", {
        p_org: key.org_id,
        p_report: report,
      });
      return findError ? response({ error: "Unavailable" }, 503) : response({ data });
    }
    if (resource === "reports" && path[2] === "pdf-link") {
      const ticket = `rvl_${Array.from(crypto.getRandomValues(new Uint8Array(32)), (n) => n.toString(16).padStart(2, "0")).join("")}`,
        expires = new Date(Date.now() + 300000).toISOString();
      const logged = await db.from("audit_log").insert({
        org_id: key.org_id,
        action: "api_summary_pdf_link",
        entity: "reports",
        entity_id: report,
      });
      if (logged.error) return response({ error: "Unavailable" }, 503);
      const stored = await db.from("enterprise_pdf_links").insert({
        token_hash: await digestCredential(ticket),
        org_id: key.org_id,
        report_id: report,
        key_id: key.id,
        expires_at: expires,
      });
      if (stored.error) return response({ error: "Unavailable" }, 503);
      // Relative URL avoids trusting an attacker-controlled Host header.
      return response({ url: `/api/public/v1/pdf/${ticket}`, expires_at: expires });
    }
    return resource === "audits"
      ? response({ data: value })
      : response({ error: "Not found" }, 404);
  } catch {
    return response({ error: "Invalid request or unavailable service" }, 400);
  }
}
