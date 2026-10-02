import { useNavigate } from "@/lib/router-compat";
import { supabase } from "@/lib/supabase";
import { useAsync } from "@/lib/hooks";
import { useAuth } from "@/lib/auth";
import { RUN_STATUS_LABEL, date, dateTime, usd } from "@/lib/format";
import type { AuditRun } from "@/types";
import { Badge, Card, LinkButton, Loadable, PageHeader, Table } from "@/components/ui";

export const runLink = (r: AuditRun) =>
  r.status === "complete" ? `/app/audits/${r.id}/report` : r.status === "awaiting_notes" ? `/app/audits/${r.id}/sample` : `/app/audits/${r.id}/status`;

export default function Audits() {
  const { ctx } = useAuth();
  const nav = useNavigate();
  const runs = useAsync(async () => {
    const { data, error } = await supabase.from("audit_runs").select("*").eq("org_id", ctx!.org_id).order("created_at", { ascending: false });
    if (error) throw error;
    return data as AuditRun[];
  }, [ctx?.org_id]);
  return (
    <div>
      <PageHeader title="Audits and reports" actions={ctx?.role === "practice_owner" && <LinkButton to="/app/onboarding?step=run">Run a new audit</LinkButton>} />
      <div className="mb-4 flex items-center justify-between gap-4 border-b border-slate-200 pb-4 text-sm">
        <span className="min-w-0 text-slate-600">Sample data · Bayview Hearing Associates · 23-page RCM &amp; A/R audit</span>
        <LinkButton to="/sample-report/hearing" variant="secondary" className="shrink-0">View report</LinkButton>
      </div>
      <Card>
        <Loadable state={runs}>{(rows) => (
          <Table rows={rows} rowKey={(r) => r.id} onRowClick={(r) => nav(runLink(r))} empty="No audits yet." columns={[
            { key: "tier", header: "Tier", render: (r) => r.tier === 1 ? "Tier 1 · revenue" : r.baseline_run_id ? "Tier 2 · 90-day re-audit" : "Tier 2 · documentation" },
            { key: "period", header: "Data period", render: (r) => `${date(r.period_start)} – ${date(r.period_end)}` },
            { key: "status", header: "Status", render: (r) => <Badge tone={r.status === "complete" ? "green" : r.status === "failed" ? "amber" : "blue"}>{RUN_STATUS_LABEL[r.status] ?? r.status}</Badge> },
            { key: "headline", header: "Headline", className: "text-right", render: (r) => r.status === "complete" ? <span className="font-semibold text-brand-800">{usd((r.totals as { headline_usd?: number } | null)?.headline_usd)}</span> : "-" },
            { key: "created_at", header: "Date", render: (r) => dateTime(r.created_at) }]} />
        )}</Loadable>
      </Card>
    </div>
  );
}
