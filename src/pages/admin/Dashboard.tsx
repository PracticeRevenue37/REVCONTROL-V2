import { Link } from "@/lib/router-compat";
import { AlertTriangle, ClipboardList, FileCheck2, UploadCloud, UserPlus } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { greeting } from "@/pages/portal/Dashboard";
import { rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { dateTime, num, usdCents } from "@/lib/format";
import { Card, Loadable, Stat, Table } from "@/components/ui";
import { FunnelOverview } from "@/components/report/FunnelOverview";
import { AdminActivity } from "@/components/report/AdminActivity";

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
  const refDue = useAsync(() => rpc<{ dataset: string; next_due: string | null; state: string }[]>("ref_due_status"), []);
  const overdue = (refDue.data ?? []).filter((r) => r.state === "overdue");
  const { ctx } = useAuth();
  return (
    <div className="audit-dashboard admin-dashboard space-y-5">
      <section className="admin-welcome">
        <div className="min-w-0">
          <p className="text-sm text-ink-muted">{greeting()}{ctx?.full_name ? `, ${ctx.full_name.split(" ")[0]}` : ""}</p>
          <h1 className="mt-1">Admin overview</h1>
          <p className="mt-2 max-w-xl text-sm text-ink-muted">Welcome back</p>
        </div>
      </section>
      <Loadable state={d}>{(x) => (
        <div className="space-y-6">
          {x.alerts.length > 0 && (
            <Card title="Alerts">
              <ul className="space-y-1 text-sm">{x.alerts.map((a, i) => <li key={i} className="flex items-center gap-2"><AlertTriangle className="h-4 w-4 text-amber-600" />{a.message}
                <span className="text-xs text-slate-400">{dateTime(a.at)}</span></li>)}</ul>
            </Card>
          )}
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {([["dash-metric-a", UserPlus, "Signups", x.this_week.signups], ["dash-metric-b", UploadCloud, "Uploads", x.this_week.uploads],
              ["dash-metric-c", FileCheck2, "Reports delivered", x.this_week.reports_delivered], ["dash-metric-d", ClipboardList, "Tier 2 requests", x.this_week.tier2_requests]] as const).map(([cls, Icon, label, v]) => (
              <div key={label} className={`dash-metric ${cls}`}>
                <Icon className="h-5 w-5" />
                <span className="admin-metric-label">{label}</span><strong>{num(v)}</strong>
                <span className="admin-metric-period">This week</span>
              </div>))}
          </div>
          <AdminActivity funnel={x.funnel} week={x.this_week} />
          <div className="admin-chart-row">
          <Card title="Funnel by ad campaign">
            <Table rows={x.funnel_by_campaign} rowKey={(r) => `${r.source}-${r.campaign}`} columns={[
              { key: "source", header: "Source" }, { key: "campaign", header: "Campaign" },
              ...FUNNEL.map(([k, l]) => ({ key: k, header: l, className: "text-right" }))]} />
          </Card>
          <Card title="Reference data" actions={<Link to="/admin/reference" className="text-sm font-medium">View datasets</Link>}>
            {overdue.length ? <ul className="space-y-3 text-sm">{overdue.map((r) => <li key={r.dataset} className="flex items-start gap-2"><AlertTriangle className="h-4 w-4 shrink-0" /><span><strong>{r.dataset}</strong><span className="block text-ink-muted">Overdue{r.next_due ? ` since ${r.next_due}` : ""}</span></span></li>)}</ul>
              : <p className="text-sm text-ink-muted">{refDue.loading ? "Checking…" : refDue.error ? "Reference status unavailable." : "All reference datasets are up to date."}</p>}
          </Card>
          </div>
          <div className="admin-chart-row">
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
          <FunnelOverview funnel={x.funnel} />
        </div>
      )}</Loadable>
    </div>
  );
}
