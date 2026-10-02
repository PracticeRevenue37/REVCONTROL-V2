import { Link } from "@/lib/router-compat";
import { AlertTriangle } from "lucide-react";
import { rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { dateTime, num, usdCents } from "@/lib/format";
import { Card, Loadable, PageHeader, Stat, Table } from "@/components/ui";
import { Bars } from "@/components/report/common";

type Dash = {
  this_week: { signups: number; uploads: number; reports_delivered: number; tier2_requests: number };
  funnel: Record<string, number>;
  funnel_by_campaign: Record<string, string | number>[];
  failing_runs: { run_id: string; org_id: string; org: string; tier: number; status: string; created_at: string; failed_engines: string[] | null }[];
  alerts: { kind: string; message: string; at: string }[];
  cost: { tier2_runs: number; ai_usd: number; coder_minutes: number; coder_usd: number; cost_per_tier2_audit: number | null };
};
const FUNNEL: [string, string][] = [["signed_up", "Signed up"], ["baa_signed", "BAA signed"], ["data_uploaded", "Data uploaded"],
  ["report_delivered", "Report delivered"], ["call_booked", "Call booked"], ["tier2", "Tier 2"]];

export default function AdminDashboard() {
  const d = useAsync(() => rpc<Dash>("admin_dashboard"), []);
  return (
    <div>
      <PageHeader title="Dashboard" subtitle="This week and the whole funnel" />
      <Loadable state={d}>{(x) => (
        <div className="space-y-6">
          {x.alerts.length > 0 && (
            <Card title="Alerts">
              <ul className="space-y-1 text-sm">{x.alerts.map((a, i) => <li key={i} className="flex items-center gap-2"><AlertTriangle className="h-4 w-4 text-amber-600" />{a.message}
                <span className="text-xs text-slate-400">{dateTime(a.at)}</span></li>)}</ul>
            </Card>
          )}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Signups this week" value={num(x.this_week.signups)} /><Stat label="Uploads this week" value={num(x.this_week.uploads)} />
            <Stat label="Reports delivered this week" value={num(x.this_week.reports_delivered)} /><Stat label="Tier 2 requests this week" value={num(x.this_week.tier2_requests)} />
          </div>
          <Card title="Funnel">
            <Bars data={FUNNEL.map(([k, l]) => ({ stage: l, count: x.funnel[k] ?? 0 }))} x="stage" bars={[{ key: "count", label: "Practices" }]} />
          </Card>
          <Card title="Funnel by ad campaign">
            <Table rows={x.funnel_by_campaign} rowKey={(r) => `${r.source}-${r.campaign}`} columns={[
              { key: "source", header: "Source" }, { key: "campaign", header: "Campaign" },
              ...FUNNEL.map(([k, l]) => ({ key: k, header: l, className: "text-right" }))]} />
          </Card>
          <div className="grid gap-6 lg:grid-cols-2">
            <Card title="Runs needing attention">
              <Table rows={x.failing_runs} rowKey={(r) => r.run_id} empty="No failing runs." columns={[
                { key: "org", header: "Practice", render: (r) => <Link to={`/admin/orgs/${r.org_id}`}>{r.org}</Link> },
                { key: "tier", header: "Tier" }, { key: "status", header: "Status" },
                { key: "failed", header: "Failed engines", render: (r) => r.failed_engines?.join(", ") ?? "-" },
                { key: "created_at", header: "Started", render: (r) => dateTime(r.created_at) }]} />
            </Card>
            <Card title="Operating cost" subtitle="Cost per Tier 2 audit = AI tokens × price + coder minutes × cost (PRD 18.4)">
              <div className="grid grid-cols-2 gap-3">
                <Stat label="AI cost" value={usdCents(x.cost.ai_usd)} /><Stat label="Coder cost" value={usdCents(x.cost.coder_usd)} hint={`${x.cost.coder_minutes} minutes`} />
                <Stat label="Tier 2 audits" value={num(x.cost.tier2_runs)} /><Stat label="Cost per Tier 2 audit" value={usdCents(x.cost.cost_per_tier2_audit)} />
              </div>
            </Card>
          </div>
        </div>
      )}</Loadable>
    </div>
  );
}
