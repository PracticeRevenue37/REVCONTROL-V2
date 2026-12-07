import { useMemo, useState } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, Download } from "lucide-react";
import { useParams } from "@/lib/router-compat";
import { supabase } from "@/lib/supabase";
import { rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { downloadCsv } from "@/lib/csv";
import { date, num, usdCents } from "@/lib/format";
import { metricClaimCsvRow, metricLabel, type MetricClaim } from "@/lib/overview-v1";
import { reportWording } from "@/lib/report-wording";
import type { ReportPayload } from "@/types";
import { Alert, Button, Field, Input, LinkButton, Loadable, PageHeader, Select } from "@/components/ui";

const PAGE_SIZE = 50;
type ReportRow = { id: string; org_id: string; run_id: string; version: number; payload: ReportPayload };
type PayerRow = { id: string; name: string };

export default function MetricClaims() {
  const { reportId = "", metric = "" } = useParams<{ reportId: string; metric: string }>();
  const [page, setPage] = useState(0);
  const [payer, setPayer] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const report = useAsync(async () => {
    if (!reportId || !metric) throw new Error("Metric details are unavailable.");
    const { data, error } = await supabase
      .from("reports")
      .select("id,org_id,run_id,version,payload")
      .eq("id", reportId)
      .single();
    if (error || !data) throw new Error("This saved report is unavailable or you do not have access.");
    return data as ReportRow;
  }, [reportId, metric]);

  const payers = useAsync(async () => {
    if (!report.data) return [] as PayerRow[];
    const { data, error } = await supabase
      .from("payers")
      .select("id,name")
      .eq("org_id", report.data.org_id)
      .order("name");
    if (error) throw new Error("Payer filters are unavailable. You can still view all claims.");
    return (data ?? []) as PayerRow[];
  }, [report.data?.id]);

  const args = useMemo(() => ({
    p_report: reportId,
    p_metric: metric,
    p_offset: page * PAGE_SIZE,
    p_limit: PAGE_SIZE,
    p_payer: payer || null,
    p_from: from || null,
    p_to: to || null,
  }), [reportId, metric, page, payer, from, to]);

  const rows = useAsync(async () => {
    if (!report.data) return [] as MetricClaim[];
    return rpc<MetricClaim[]>("report_metric_claims_page", args);
  }, [report.data?.id, args]);

  const exportRows = async () => {
    setExporting(true);
    setExportError(null);
    try {
      const all: MetricClaim[] = [];
      for (let offset = 0; offset < 10000; offset += 200) {
        const batch = await rpc<MetricClaim[]>("report_metric_claims_page", {
          ...args,
          p_offset: offset,
          p_limit: 200,
        });
        all.push(...batch);
        if (batch.length < 200) break;
        if (offset + 200 >= 10000) throw new Error("This export is too large. Please filter it by payer or date.");
      }
      downloadCsv(`${metric.replace(/[^a-z0-9_-]+/gi, "-")}-claims.csv`, all.map(metricClaimCsvRow));
    } catch (e) {
      setExportError(e instanceof Error ? e.message : "Could not export the claim list.");
    } finally {
      setExporting(false);
    }
  };

  const total = rows.data?.[0]?.total_count ?? 0;
  const changeFilters = (setter: (value: string) => void) => (value: string) => {
    setter(value);
    setPage(0);
  };

  return (
    <div className="metric-claims">
      <LinkButton to={report.data ? `/app/audits/${report.data.run_id}/report` : "/app/audits"} variant="ghost" className="!justify-start !px-0">
        <ArrowLeft className="h-4 w-4" /> Back to audit report
      </LinkButton>
      <PageHeader
        title={metricLabel(metric)}
        subtitle={report.data ? `${report.data.payload.meta.practice} · saved report version ${report.data.version} · masked claim details` : "Saved report metric"}
        actions={<Button variant="secondary" onClick={exportRows} loading={exporting} disabled={!report.data} hint="Open an available saved report first"><Download className="h-4 w-4" /> Export CSV</Button>}
      />
      <Alert kind="info">Claim and patient identifiers are masked. Each view and CSV export is recorded in the audit log.</Alert>
      <div className="metric-claims-filters no-print">
        <Field label="Payer">
          <Select aria-label="Filter claims by payer" value={payer} onChange={(e) => changeFilters(setPayer)(e.target.value)} placeholder="All payers" options={(payers.data ?? []).map((p) => [p.id, reportWording(p.name)])} />
        </Field>
        <Field label="DOS from"><Input aria-label="Filter service date from" type="date" value={from} max={to || undefined} onChange={(e) => changeFilters(setFrom)(e.target.value)} /></Field>
        <Field label="DOS to"><Input aria-label="Filter service date to" type="date" value={to} min={from || undefined} onChange={(e) => changeFilters(setTo)(e.target.value)} /></Field>
        <Button variant="ghost" onClick={() => { setPayer(""); setFrom(""); setTo(""); setPage(0); }}>Clear filters</Button>
      </div>
      {payers.error && <Alert kind="warning">{payers.error}</Alert>}
      {exportError && <Alert kind="error">{exportError}</Alert>}
      <Loadable state={rows}>
        {(items) => <>
          <div className="overview-table-wrap">
            <table className="overview-table metric-claims-table">
              <thead><tr>{["Claim", "DOS", "Payer", "Provider", "CPT", "Billed", "Expected", "Paid", "Balance", "Metric amount", "Status", "Denial / rejection", "Patient"].map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
              <tbody>{items.map((row) => <tr key={`${row.claim_id}:${row.claim_line_id ?? "claim"}`}>
                <td className="whitespace-nowrap font-medium">{row.claim_number ?? "Not available"}</td>
                <td className="whitespace-nowrap">{date(row.dos)}</td>
                <td>{reportWording(row.payer_name)}</td>
                <td>{row.provider_name}</td>
                <td className="whitespace-nowrap">{row.cpt ?? "—"}</td>
                <td className="overview-number">{usdCents(row.billed)}</td>
                <td className="overview-number">{row.expected === null ? "—" : usdCents(row.expected)}</td>
                <td className="overview-number">{usdCents(row.paid)}</td>
                <td className="overview-number">{usdCents(row.balance)}</td>
                <td className="overview-number">{usdCents(row.amount)}</td>
                <td className="whitespace-nowrap">{row.status.replaceAll("_", " ")}</td>
                <td>{row.denial_code ?? "—"}</td>
                <td className="whitespace-nowrap">{row.patient_masked ?? "Not available"}</td>
              </tr>)}</tbody>
            </table>
            {!items.length && <div className="overview-empty">No claims match this metric and the selected filters.</div>}
          </div>
          <div className="metric-claims-pagination no-print">
            <p>{total ? `${num(page * PAGE_SIZE + 1)}–${num(Math.min((page + 1) * PAGE_SIZE, total))} of ${num(total)}` : "0 claims"}</p>
            <div><Button variant="secondary" disabled={page === 0} onClick={() => setPage((n) => Math.max(0, n - 1))}><ChevronLeft className="h-4 w-4" /> Previous</Button><Button variant="secondary" disabled={(page + 1) * PAGE_SIZE >= total} onClick={() => setPage((n) => n + 1)}>Next <ChevronRight className="h-4 w-4" /></Button></div>
          </div>
        </>}
      </Loadable>
    </div>
  );
}
