// PROPOSAL ONLY. Wire into the practice report screen and browser print, not operational exports.
import { buildRcmReport } from "@/lib/report-to-rcm";
import type { ReportPayload } from "@/types";
import { readAppendices, type ReportIdentity } from "./readers";

type ReportVersion = {
  id: string;
  version: number;
  payload: ReportPayload & { plan_locked?: boolean };
};
type AppendixCall = Parameters<typeof readAppendices>[0];

export async function prepareWebAppendices(
  report: ReportVersion,
  runId: string,
  call: AppendixCall,
) {
  if (report.payload.meta.run_id !== runId) throw new Error("Report version unavailable.");
  if (report.payload.meta.tier !== 1 || report.payload.plan_locked) return null;
  const id: ReportIdentity = { report_id: report.id, run_id: runId, version: report.version };
  return readAppendices(call, id);
}

// Call after the existing download step-up/logging. Surface errors; do not print empty rows on failure.
export async function prepareBrowserPdf(report: ReportVersion, runId: string, call: AppendixCall) {
  const appendix = await prepareWebAppendices(report, runId, call);
  return buildRcmReport(report.payload, appendix ?? undefined);
}
