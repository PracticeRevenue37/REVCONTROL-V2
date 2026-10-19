import { useMemo, useState } from "react";
import { Building2 } from 'lucide-react';
import { useAdminSearchEntries } from '@/components/ui/admin-presentation';
import { useNavigate } from "@/lib/router-compat";
import { rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { LEAD_STATUS_LABEL, date, usd } from "@/lib/format";
import { Badge, Button, Card, Input, Loadable, PageHeader, Select, Table } from "@/components/ui";

type Org = { id: string; name: string; specialty: string | null; lead_status: string | null; is_client: boolean; created_at: string;
  provider_count: number | null; headline_usd: number | null; last_run_status: string | null; coders: string | null; sales_reps: string | null; utm_campaign: string | null };

export default function Orgs() {
  const nav = useNavigate();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [view, setView] = useState<"table" | "pipeline">("table");
  const orgs = useAsync(() => rpc<Org[]>("admin_org_list", { p_search: search || null, p_status: status || null }), [search, status]);
  const entries = useMemo(() => (orgs.data ?? []).map(org => ({ id: org.id, label: org.name, detail: 'Practice', open: () => nav(`/admin/orgs/${org.id}`) })), [orgs.data, nav]);
  useAdminSearchEntries('practices', entries);
  return (
    <div>
      <PageHeader title="Organizations" subtitle="Practices, audit progress and team assignments." />
      <div className="mb-4 inline-flex rounded-lg border border-line bg-white p-1" role="group" aria-label="View">
        {(["table", "pipeline"] as const).map((v) => <Button key={v} type="button" variant="ghost" aria-pressed={view === v} onClick={() => setView(v)}
          className={`rounded-md px-4 py-2 text-sm font-medium ${view === v ? "bg-brand-800 text-white" : "text-ink-muted hover:bg-slate-100"}`}>{v === "table" ? "Table" : "Lead pipeline"}</Button>)}
      </div>
      <Card>
        {orgs.data && <div className="admin-mini-stats"><Button variant="secondary" aria-pressed={!status} onClick={() => setStatus('')}>Total <strong>{orgs.data.length}</strong></Button>{[...new Set(orgs.data.map(org => org.lead_status).filter((value): value is string => Boolean(value)))].slice(0, 3).map(value => <Button key={value} variant="secondary" aria-pressed={status === value} onClick={() => setStatus(status === value ? '' : value)}>{LEAD_STATUS_LABEL[value] ?? value}<strong>{orgs.data?.filter(org => org.lead_status === value).length}</strong></Button>)}</div>}
        <div className="mb-4 flex flex-wrap gap-2">
          <Input className="max-w-xs" placeholder="Search practice name" value={search} onChange={(e) => setSearch(e.target.value)} />
          <Select className="max-w-[220px]" value={status} onChange={(e) => setStatus(e.target.value)} placeholder="All statuses"
            options={Object.entries(LEAD_STATUS_LABEL) as [string, string][]} />
        </div>
        <Loadable state={orgs}>{(rows) => view === "pipeline" ? <Pipeline rows={rows} onOpen={(id) => nav(`/admin/orgs/${id}`)} /> : (
          <div className="overflow-x-auto"><Table rows={rows} rowKey={(r) => r.id} onRowClick={(r) => nav(`/admin/orgs/${r.id}`)} columns={[
            { key: "name", header: "Practice", render: (r) => <div className="admin-record-identity"><span className="workspace-avatar"><Building2 size={17} /></span><span><span className="font-medium">{r.name}</span><small>{r.specialty} · {r.provider_count ?? "?"} providers</small></span></div> },
            { key: "lead_status", header: "Status", render: (r) => <><Badge tone="brand">{LEAD_STATUS_LABEL[r.lead_status ?? ""] ?? r.lead_status}</Badge>{r.is_client && <span className="ml-1"><Badge tone="green">Client</Badge></span>}</> },
            { key: "headline", header: "Headline $", className: "text-right", render: (r) => (r.headline_usd ? <strong className="text-emerald-700">{usd(r.headline_usd)}</strong> : "-") },
            { key: "coders", header: "Coder", render: (r) => r.coders ?? "-" }, { key: "sales", header: "Sales rep", render: (r) => r.sales_reps ?? "-" },
            { key: "campaign", header: "Campaign", render: (r) => r.utm_campaign ?? "-" }, { key: "created_at", header: "Signed up", render: (r) => date(r.created_at.slice(0, 10)) }]} /></div>
        )}</Loadable>
      </Card>
    </div>
  );
}

const STAGES: [string, string, string[]][] = [
  ["signed_up", "Signed up", ["signed_up"]], ["baa_signed", "BAA signed", ["baa_signed"]], ["data_uploaded", "Data uploaded", ["data_uploaded"]],
  ["report_delivered", "Report delivered", ["report_delivered"]], ["call_booked", "Call booked", ["call_booked"]], ["tier2", "Tier 2", ["tier2_requested", "tier2_delivered"]],
];
const H48 = 48 * 3600 * 1000;
/** Kanban of leads by stage. Warns on delivered reports with no call booked after 48 hours (age measured from sign-up). */
function Pipeline({ rows, onOpen }: { rows: Org[]; onOpen: (id: string) => void }) {
  return (
    <div className="-mx-4 overflow-x-auto px-4 pb-2">
      <div className="grid auto-cols-[minmax(240px,1fr)] grid-flow-col gap-3">
        {STAGES.map(([key, label, statuses]) => {
          const items = rows.filter((r) => statuses.includes(r.lead_status ?? "signed_up"));
          return (
            <section key={key} className="rounded-lg bg-slate-100 p-3">
              <h3 className="mb-2 flex items-center justify-between font-sans text-sm font-semibold text-ink-heading">{label}<span className="rounded-full bg-white px-2 text-xs text-ink-muted">{items.length}</span></h3>
              <ul className="space-y-2">
                {items.map((r) => {
                  const stale = key === "report_delivered" && Date.now() - Date.parse(r.created_at) > H48;
                  return (
                    <li key={r.id}>
                      <Button type="button" variant="secondary" onClick={() => onOpen(r.id)} className={`ui-clickable-card !block w-full !whitespace-normal !rounded-md border bg-white !p-3 !text-left ${stale ? "border-accent-500" : "border-line"} hover:border-brand-500`}>
                        <div className="font-medium text-ink-heading">{r.name}</div>
                        <div className="text-sm text-ink-muted">{r.specialty ?? "-"} · {r.provider_count ?? "?"} providers</div>
                        {r.headline_usd ? <div className="tabular mt-1 text-sm font-semibold text-success-700">{usd(r.headline_usd)}</div> : null}
                        {stale && <div className="mt-2 rounded bg-accent-50 px-2 py-1 text-xs font-semibold text-accent-700">Warning: waiting over 48 hours for a call</div>}
                      </Button>
                    </li>
                  );
                })}
                {items.length === 0 && <li className="text-sm text-ink-muted">No leads</li>}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
