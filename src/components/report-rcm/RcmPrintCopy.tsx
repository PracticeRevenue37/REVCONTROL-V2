import { useCallback, useEffect, useState } from "react";
import { rpc } from "@/lib/api";
import type { ReportPayload } from "@/types";
import type { RcmAuditReport } from "@/data/demoHearingReport";
import { buildRcmReport, type AppealRow } from "@/lib/report-to-rcm";
import { RcmReport } from "./Report";

/** Builds the sample-report design from an engine payload, mounts it print-only and opens the print dialog. */
export function useRcmPdf(runId: string | undefined, payload: ReportPayload | null) {
  const [report, setReport] = useState<RcmAuditReport | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!report) return;
    const done = () => setReport(null);
    window.addEventListener("afterprint", done);
    const t = window.setTimeout(() => window.print(), 300);
    return () => { window.clearTimeout(t); window.removeEventListener("afterprint", done); };
  }, [report]);
  const download = useCallback(async () => {
    if (!payload || !runId) return;
    setBusy(true);
    try {
      await rpc("log_event", { p_action: "download_report", p_entity: "audit_runs", p_entity_id: runId }).catch(() => null);
      const load = (kind: "denials" | "underpayments") => rpc<AppealRow[]>("report_appeal_list", { p_run: runId, p_kind: kind }).catch(() => [] as AppealRow[]);
      const [denials, underpayments] = payload.meta.tier === 1 ? await Promise.all([load("denials"), load("underpayments")]) : [[], []];
      setReport(buildRcmReport(payload, { denials: denials ?? [], underpayments: underpayments ?? [] }));
    } finally { setBusy(false); }
  }, [payload, runId]);
  return { download, busy, printing: !!report, copy: report ? <RcmPrintCopy report={report} /> : null };
}

export function RcmPrintCopy({ report }: { report: RcmAuditReport }) {
  return <div className="rcm-print-copy print-only" aria-hidden="true"><RcmReport report={report} /></div>;
}
