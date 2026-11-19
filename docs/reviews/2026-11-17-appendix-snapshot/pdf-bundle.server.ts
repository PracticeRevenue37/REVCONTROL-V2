// PROPOSAL ONLY. Planned destination: src/backend/fns/report-pdf-bundle.server.ts.
import { buildRcmReport } from "@/lib/report-to-rcm";
import type { ReportPayload } from "@/types";
import { matchesReport, readAppendices, type ReportIdentity } from "@/lib/report-appendix";

type Result = PromiseLike<{ data: unknown; error: unknown }>;
type ReportRpc = {
  (fn: "report_for_viewer", params: { p_run: string }): Result;
  (
    fn: "report_appendix_for_version",
    params: { p_report: string; p_run: string; p_version: number },
  ): Result;
};

// Current-version PDF only, matching the practice portal's existing download restriction.
// Call with the signed-in user's RPC client, after the existing PDF flag and step-up checks.
export async function readPdfBundle(rpc: ReportRpc, id: ReportIdentity) {
  const { data, error } = await rpc("report_for_viewer", { p_run: id.run_id });
  const report = data as {
    id?: string;
    version?: number;
    payload?: ReportPayload & { plan_locked?: boolean };
  } | null;
  const payload = report?.payload;
  if (
    error ||
    !report?.id ||
    !report.version ||
    !payload?.meta ||
    !payload.headline ||
    !Array.isArray(payload.findings) ||
    !matchesReport(
      { report_id: report.id, run_id: payload.meta.run_id, version: report.version },
      id,
    )
  )
    throw new Error("Report version unavailable.");
  const appendix =
    payload.meta.tier === 1 && !payload.plan_locked
      ? await readAppendices((args) => rpc("report_appendix_for_version", args), id)
      : undefined;
  // Existing handler still renders with bundled fonts, logs the download, and returns no-store.
  return buildRcmReport(payload, appendix);
}
