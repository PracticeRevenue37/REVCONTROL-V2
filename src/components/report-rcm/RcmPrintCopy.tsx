import { useCallback, useEffect, useState } from "react";
import { rpc } from "@/lib/api";
import type { ReportPayload } from "@/types";
import type { RcmAuditReport } from "@/data/demoHearingReport";
import { buildRcmReport, type AppealRow } from "@/lib/report-to-rcm";
import { RcmReport } from "./Report";
import { ensureStepUp } from "@/lib/security-client";
import { validatedBrand, type PartnerBrand } from "@/lib/enterprise";
import { reportPrintTitle } from "@/lib/report-display";

/** Builds the sample-report design from an engine payload, mounts it print-only and opens the print dialog. */
export function useRcmPdf(runId: string | undefined, payload: ReportPayload | null) {
  const [copy, setCopy] = useState<{ report: RcmAuditReport; isTest: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [brand, setBrand] = useState<PartnerBrand | null>(null);
  useEffect(() => {
    if (!copy) return;
    const previous = document.title;
    const done = () => setCopy(null);
    window.addEventListener("afterprint", done);
    const t = window.setTimeout(() => {
      document.title = reportPrintTitle(copy.report.practiceName, copy.report.reportDate);
      window.print();
    }, 300);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("afterprint", done);
      document.title = previous;
    };
  }, [copy]);
  const download = useCallback(async () => {
    if (!payload || !runId) return;
    setBusy(true);
    try {
      await ensureStepUp();
      await rpc("log_event", {
        p_action: "download_report",
        p_entity: "audit_runs",
        p_entity_id: runId,
      });
      const { supabase } = await import("@/lib/supabase");
      const { data: run, error: runError } = await supabase
        .from("audit_runs")
        .select("org_id")
        .eq("id", runId)
        .single();
      if (runError || !run) throw new Error("Report unavailable");
      const { data: org, error: orgError } = await supabase
        .from("organizations")
        .select("is_test")
        .eq("id", run.org_id)
        .maybeSingle();
      if (orgError) throw orgError;
      setBrand(validatedBrand(await rpc("enterprise_brand", { p_org: run.org_id })));
      const load = async (kind: "denials" | "underpayments") => {
        const { supabase } = await import("@/lib/supabase");
        const { data, error } = await supabase.rpc("report_appeal_list", {
          p_run: runId,
          p_kind: kind,
        });
        if (error) throw new Error("Could not prepare the report. Please try again.");
        return data as AppealRow[];
      };
      // Free plan: no claim-level appendix (the server also refuses the list).
      const savedAppendix = !payload.plan_locked ? payload.appendix_snapshot : undefined;
      const [denials, underpayments] = savedAppendix
        ? [savedAppendix.denials, savedAppendix.underpayments]
        : payload.meta.tier === 1 && !payload.plan_locked
          ? await Promise.all([load("denials"), load("underpayments")])
          : [[], []];
      setCopy({
        report: buildRcmReport(payload, {
          denials: denials ?? [],
          underpayments: underpayments ?? [],
        }),
        isTest: org?.is_test === true,
      });
    } catch {
      setCopy(null);
    } finally {
      setBusy(false);
    }
  }, [payload, runId]);
  return {
    download,
    busy,
    printing: !!copy,
    copy: copy ? <RcmPrintCopy report={copy.report} isTest={copy.isTest} partner={brand} /> : null,
  };
}

export function RcmPrintCopy({
  report,
  partner,
  isTest,
}: {
  report: RcmAuditReport;
  partner?: PartnerBrand | null;
  isTest?: boolean;
}) {
  return (
    <div className="rcm-print-copy print-only" aria-hidden="true">
      <RcmReport report={report} partner={partner} isTest={isTest} />
    </div>
  );
}
