import { z } from "zod";
import { authenticatedSecurity } from "./_shared/security.server";
import { renderReportPdf } from "./report-pdf-renderer.server";
import type { RcmAuditReport } from "@/data/demoHearingReport";
import { reportPrintTitle } from "@/lib/report-display";

const input = z
  .object({
    report_id: z.string().uuid(),
    run_id: z.string().uuid(),
    version: z.number().int().positive(),
  })
  .strict();
const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
export function getHandler() {
  return async (req: Request) => {
    if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
    const auth = await authenticatedSecurity(req);
    if (!auth) return json({ error: "Please sign in again." }, 401);
    const body = await req.text();
    if (body.length > 2000) return json({ error: "Invalid report request" }, 400);
    const parsed = input.safeParse(
      await Promise.resolve()
        .then(() => JSON.parse(body))
        .catch(() => null),
    );
    if (!parsed.success) return json({ error: "Invalid report request" }, 400);
    const step = await auth.db.rpc("security_require_step_up");
    if (step.error) return json({ error: "Please verify your identity again." }, 403);
    const flag = await auth.db.rpc("feature_enabled", {
      p_flag: "server_report_pdf",
      p_org: auth.ctx.org_id ?? null,
    });
    if (flag.error || flag.data !== true)
      return json({ error: "Server PDF is not enabled yet." }, 503);
    // Installation must supply one authorized, immutable version-bound bundle; never fall back to live appendix rows.
    const bundle = await auth.db.rpc("report_pdf_bundle", {
      p_report: parsed.data.report_id,
      p_run: parsed.data.run_id,
      p_version: parsed.data.version,
    });
    if (
      bundle.error?.code === "PGRST202" &&
      /function public\.report_pdf_bundle(?:\(|\s)/.test(bundle.error.message ?? "")
    )
      return json(
        {
          error: "Server PDF is awaiting the reviewed report snapshot setup.",
          code: "PDF_SNAPSHOT_UNAVAILABLE",
        },
        503,
      );
    if (bundle.error)
      return json(
        { error: "Could not access this report PDF. Please verify your access and try again.", code: "PDF_BUNDLE_FAILED" },
        bundle.error.code === "42501" ? 403 : 503,
      );
    if (!bundle.data) return json({ error: "Report version unavailable" }, 409);
    const value = bundle.data as { report_id?: string; version?: number; report?: RcmAuditReport };
    if (
      value.report_id !== parsed.data.report_id ||
      value.version !== parsed.data.version ||
      value.report?.template !== "rcm_ar_audit"
    )
      return json({ error: "Report version unavailable" }, 409);
    try {
      const bytes = await renderReportPdf(value.report);
      const logged = await auth.db.rpc("log_event", {
        p_action: "download_report",
        p_entity: "reports",
        p_entity_id: parsed.data.report_id,
      });
      if (logged.error)
        return json({ error: "Could not record the download. Please try again." }, 503);
      return new Response(Uint8Array.from(bytes), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(reportPrintTitle(value.report.practiceName, value.report.reportDate) + ".pdf")}`,
          "Cache-Control": "no-store",
        },
      });
    } catch {
      return json({ error: "Could not prepare the report PDF. Please try again." }, 503);
    }
  };
}
