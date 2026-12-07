import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "@/lib/router-compat";
import { CalendarDays, FileSearch, Printer, RefreshCw } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { invoke, rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { useAuth } from "@/lib/auth";
import { downloadCsv } from "@/lib/csv";
import { underpaymentCsvRow } from "@/lib/underpayment-presentation";
import { CallRequestForm } from "@/components/support/CallRequestForm";
import { downloadServerReport } from "@/lib/report-pdf-download";
import { date } from "@/lib/format";
import { reportPrintTitle } from "@/lib/report-display";
import { BOOKING_URL } from "@/lib/constants";
import type { AuditRun, ReportPayload } from "@/types";
import { Alert, Button, Loadable, Modal, PageHeader, Spinner } from "@/components/ui";
import { ReportView } from "@/components/report/ReportView";
import { RcmReport } from "@/components/report-rcm/Report";
import type { RcmAuditReport } from "@/data/demoHearingReport";
import { useRcmPdf } from "@/components/report-rcm/RcmPrintCopy";
import { validatedBrand } from "@/lib/enterprise";
import { reportReadError, reportIsCorrecting, versionLabel } from "@/lib/product-operations";
import { reportVisit } from "@/lib/report-visit";
import { LinkButton, Select } from "@/components/ui";

type ReportRow = {
  id: string;
  version: number;
  template?: string;
  payload: ReportPayload | RcmAuditReport;
  published_at: string | null;
  unpublished_at?: string | null;
  change_note?: string | null;
  findings_updated?: number | null;
};

export default function Report() {
  const { runId } = useParams();
  const { ctx } = useAuth();
  const nav = useNavigate();
  const [selectedVersion, setSelectedVersion] = useState("");
  const visit = useRef<{ runId: string; log: ReturnType<typeof reportVisit> } | null>(null);
  const [historyRequested, setHistoryRequested] = useState(false);
  const brand = useAsync(
    () =>
      ctx?.org_id
        ? rpc("enterprise_brand", { p_org: ctx.org_id }).then(validatedBrand)
        : Promise.resolve(null),
    [ctx?.org_id],
  );
  const state = useAsync(async () => {
    if (!runId) throw new Error("Report not found");
    const [r, rep, t2] = await Promise.all([
      supabase.from("audit_runs").select("*").eq("id", runId).maybeSingle(),
      supabase.rpc("report_for_viewer", { p_run: runId }),
      supabase
        .from("audit_runs")
        .select("id,status")
        .eq("source_run_id", runId)
        .eq("tier", 2)
        .is("baseline_run_id", null)
        .limit(1),
    ]);
    const failure = reportReadError(r.error) ?? reportReadError(rep.error);
    if (failure)
      throw new Error(
        failure === "not_found" ? "Report not found" : "Report unavailable. Please try again.",
      );
    if (!r.data) throw new Error("Report not found");
    const flag = await rpc<boolean>("feature_enabled", {
      p_flag: "report_history",
      p_org: r.data.org_id,
    });
    // Server returns the latest published version, already trimmed to the summary for Free practices.
    const correcting = reportIsCorrecting(rep.data);
    const latest = correcting ? null : ((rep.data as ReportRow | null) ?? null);
    return {
      run: r.data as AuditRun,
      correcting,
      latest,
      historyEnabled: flag,
      tier2: (t2.data ?? [])[0] as { id: string; status: string } | undefined,
    };
  }, [runId]);
  const history = useAsync(
    () =>
      runId && historyRequested && state.data?.historyEnabled && state.data.latest
        ? rpc<ReportRow[]>("report_version_history", { p_run: runId })
        : Promise.resolve([]),
    [runId, historyRequested, state.data?.historyEnabled, state.data?.latest?.id],
  );
  const latest = state.data?.latest;
  const versions = latest && history.data?.length ? history.data : latest ? [latest] : [];
  const report = latest
    ? (versions.find((x) => String(x.version) === selectedVersion) ?? latest)
    : null;
  const historical = !!report && !!latest && report.version < latest.version;
  const [book, setBook] = useState(false);
  const openBooking = () => {
    if (BOOKING_URL) window.open(BOOKING_URL, "_blank", "noopener,noreferrer");
    setBook(true);
  };
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const owner = ctx?.role === "practice_owner";

  useEffect(() => {
    if (!runId || !report || state.data?.run.id !== runId || state.loading || state.error) return;
    if (visit.current?.runId !== runId)
      visit.current = {
        runId,
        log: reportVisit((p_report, p_visit) => rpc("log_report_view_once", { p_report, p_visit })),
      };
    void visit.current.log(report.id);
  }, [report?.id, state.data?.run.id, state.loading, state.error, runId]);
  // Tier 2: after the last QA decision the report is published automatically
  useEffect(() => {
    if (state.data?.run.tier === 2 && state.data.run.status === "scoring" && owner) {
      invoke("audit-action", { action: "tier2_publish", run_id: runId })
        .then(() => state.reload(true))
        .catch(() => null);
    }
  }, [state.data?.run.status]); // eslint-disable-line react-hooks/exhaustive-deps

  const engPayload = (() => {
    const pl = report?.payload as Partial<ReportPayload> | undefined;
    return pl && pl.meta && pl.headline && Array.isArray(pl.findings)
      ? (pl as ReportPayload)
      : null;
  })();
  const pdf = useRcmPdf(runId, engPayload);
  const pdfFlag = useAsync(
    () =>
      rpc<boolean>("feature_enabled", { p_flag: "server_report_pdf", p_org: ctx?.org_id ?? null }),
    [ctx?.org_id],
  );
  const print = async () => {
    if (pdfFlag.data !== true) return pdf.download();
    if (!report || !runId) return;
    setBusy(true);
    setErr(null);
    try {
      await downloadServerReport(
        { report_id: report.id, run_id: runId, version: report.version },
        async () => {
          if (engPayload) await pdf.download();
          else {
            const saved = report.payload as RcmAuditReport;
            const prevTitle = document.title;
            if (typeof saved.practiceName === "string" && typeof saved.reportDate === "string")
              document.title = reportPrintTitle(saved.practiceName, saved.reportDate);
            try {
              window.print();
            } finally {
              document.title = prevTitle;
            }
          }
        },
        engPayload
          ? `${reportPrintTitle(engPayload.meta.practice, engPayload.meta.generated_at)}.pdf`
          : (report.payload as RcmAuditReport).pdfName,
      );
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not prepare the PDF.");
    } finally {
      setBusy(false);
    }
  };
  const appeal = async (kind: "underpayments" | "denials") => {
    try {
      const rows = await rpc<Record<string, unknown>[]>("report_appeal_list", {
        p_run: runId,
        p_kind: kind,
      });
      downloadCsv(
        `${kind === "underpayments" ? "underpayment-appeal-list" : "recoverable-denials"}.csv`,
        kind === "underpayments" ? rows.map(underpaymentCsvRow) : rows,
      );
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
  };
  const requestTier2 = async () => {
    setBusy(true);
    setErr(null);
    try {
      nav(`/app/audits/${await rpc<string>("request_tier2", { p_tier1_run: runId })}/sample`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const reaudit = async () => {
    setBusy(true);
    setErr(null);
    try {
      nav(`/app/audits/${await rpc<string>("start_reaudit", { p_baseline_run: runId })}/sample`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  if (state.error === "Report not found")
    return (
      <div>
        <PageHeader title="Report not found" />
        <Alert kind="info">This report is unavailable or you do not have access to it.</Alert>
        <LinkButton to="/app/audits">Back to audits</LinkButton>
      </div>
    );

  return (
    <>
      <div className="no-print mb-5 space-y-2">
        {state.data?.historyEnabled && latest && (
          <>
            <FieldVersion
              versions={versions}
              selected={String(report?.version ?? "")}
              onChange={setSelectedVersion}
              onOpen={() => {
                if (!historyRequested) setHistoryRequested(true);
                else if (history.error) void history.reload();
              }}
            />
            {history.error && (
              <p role="status" className="text-sm text-ink-muted">
                Could not load previous versions. Open the list to try again.
              </p>
            )}
            {report?.change_note && <p className="text-sm text-ink-muted">{report.change_note}</p>}
            {historical && (
              <Alert kind="info">
                Previous published version. Exports and current action lists are available from the
                latest version.
              </Alert>
            )}
          </>
        )}
      </div>
      <Loadable state={state}>
        {({ run, tier2, correcting }) =>
          correcting ? (
            <div>
              <PageHeader title="Audit report" />
              <Alert kind="info">This report is being corrected</Alert>
            </div>
          ) : !report ? (
            <div>
              <PageHeader title="Audit report" />
              {run.status === "awaiting_notes" ? (
                <Alert kind="info" title="Upload your chart notes">
                  <LinkButton to={`/app/audits/${run.id}/sample`}>
                    Upload your chart notes
                  </LinkButton>
                </Alert>
              ) : run.status === "scoring" ? (
                <Spinner label="Publishing your report..." />
              ) : (
                <Alert kind="info" title="We're finishing your report">
                  Our team is doing a final check before your report is released. We'll email you
                  when it is ready.
                </Alert>
              )}
            </div>
          ) : report.template === "rcm_ar_audit" ||
            (report.payload as RcmAuditReport)?.template === "rcm_ar_audit" ? (
            <>
              <RcmReport
                report={report.payload as RcmAuditReport}
                partner={brand.data}
                onBook={openBooking}
                onDownload={pdfFlag.data === true ? print : undefined}
              />
              {err && <Alert kind="error">{err}</Alert>}
              <Modal open={book} onClose={() => setBook(false)} title="Book a review call" wide>
                <CallRequestForm />
              </Modal>
            </>
          ) : !((payload: Partial<ReportPayload>) =>
              payload?.meta &&
              payload.headline &&
              Array.isArray(payload.kpis) &&
              Array.isArray(payload.findings))(report.payload as Partial<ReportPayload>) ? (
            <div>
              <PageHeader title="Audit report" />
              <Alert kind="info" title="Full report not available">
                The saved summary does not include the complete audit report yet.
              </Alert>
            </div>
          ) : (
            <div>
              {pdf.copy}
              <div className={pdf.printing ? "no-print" : undefined}>
                <PageHeader
                  stacked
                  title={
                    run.tier === 1
                      ? "Revenue audit report"
                      : run.baseline_run_id
                        ? "90-day re-audit report"
                        : "Documentation audit report"
                  }
                  subtitle={`${(report.payload as ReportPayload).meta.practice} · ${date(run.period_start)} – ${date(run.period_end)} · version ${report.version}`}
                  actions={
                    <>
                      <Button
                        variant="secondary"
                        onClick={print}
                        loading={busy || pdf.busy}
                        disabled={historical}
                        hint="PDF is only for the current report version"
                      >
                        <Printer className="h-4 w-4" />
                        Download PDF
                      </Button>
                      <Button variant="secondary" onClick={openBooking}>
                        <CalendarDays className="h-4 w-4" />
                        Book a review call
                      </Button>
                      {run.tier === 1 &&
                        owner &&
                        (tier2 ? (
                          <Button
                            onClick={() =>
                              nav(
                                tier2.status === "complete"
                                  ? `/app/audits/${tier2.id}/report`
                                  : `/app/audits/${tier2.id}/sample`,
                              )
                            }
                          >
                            <FileSearch className="h-4 w-4" />
                            Open documentation audit
                          </Button>
                        ) : (
                          <Button onClick={requestTier2} loading={busy}>
                            <FileSearch className="h-4 w-4" />
                            Get the full documentation audit
                          </Button>
                        ))}
                      {run.tier === 2 && owner && !run.baseline_run_id && (
                        <Button variant="secondary" onClick={reaudit} loading={busy}>
                          <RefreshCw className="h-4 w-4" />
                          Start 90-day re-audit
                        </Button>
                      )}
                    </>
                  }
                />
                {err && (
                  <div className="mb-4 no-print">
                    <Alert kind="error">{err}</Alert>
                  </div>
                )}
                <ReportView
                  key={report.id}
                  p={report.payload as ReportPayload}
                  runId={run.id}
                  reportId={report.id}
                  onAppealList={historical ? undefined : appeal}
                  readOnly={historical}
                  liveData={!historical}
                  dataQuality={
                    (run as { data_quality?: import("@/lib/data-quality").DataQuality | null })
                      .data_quality
                  }
                  orgId={run.org_id}
                  cta={
                    <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-brand-200 bg-brand-50 p-5">
                      <div>
                        <div className="font-semibold text-brand-900">
                          Talk through your results with our team
                        </div>
                        <div className="text-sm text-brand-800">
                          A 20-minute review call: what to fix first and how to recover the money.
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <Button onClick={openBooking}>Book a review call</Button>
                        {run.tier === 1 && owner && !tier2 && (
                          <Button variant="secondary" onClick={requestTier2}>
                            Request documentation audit
                          </Button>
                        )}
                      </div>
                    </div>
                  }
                />
                <Modal open={book} onClose={() => setBook(false)} title="Book a review call" wide>
                  <CallRequestForm />
                </Modal>
              </div>
            </div>
          )
        }
      </Loadable>
    </>
  );
}
function FieldVersion({
  versions,
  selected,
  onChange,
  onOpen,
}: {
  versions: ReportRow[];
  selected: string;
  onChange: (v: string) => void;
  onOpen: () => void;
}) {
  return (
    <div className="max-w-xl">
      <label className="label" htmlFor="report-version">
        Report version
      </label>
      <Select
        id="report-version"
        value={selected}
        onChange={(e) => onChange(e.target.value)}
        onOpenChange={(open) => {
          if (open) onOpen();
        }}
        options={versions.map((v) => [
          String(v.version),
          versionLabel(v.version, v.findings_updated ?? null),
        ])}
      />
    </div>
  );
}
