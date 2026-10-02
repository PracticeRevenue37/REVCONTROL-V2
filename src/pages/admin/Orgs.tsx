import { useState } from "react";
import { useNavigate } from "@/lib/router-compat";
import { rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { LEAD_STATUS_LABEL, date, usd } from "@/lib/format";
import { Badge, Card, Input, Loadable, PageHeader, Select, Table } from "@/components/ui";

type Org = { id: string; name: string; specialty: string | null; lead_status: string | null; is_client: boolean; created_at: string;
  provider_count: number | null; headline_usd: number | null; last_run_status: string | null; coders: string | null; sales_reps: string | null; utm_campaign: string | null };

export default function Orgs() {
  const nav = useNavigate();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const orgs = useAsync(() => rpc<Org[]>("admin_org_list", { p_search: search || null, p_status: status || null }), [search, status]);
  return (
    <div>
      <PageHeader title="Organizations" />
      <Card>
        <div className="mb-4 flex flex-wrap gap-2">
          <Input className="max-w-xs" placeholder="Search practice name" value={search} onChange={(e) => setSearch(e.target.value)} />
          <Select className="max-w-[220px]" value={status} onChange={(e) => setStatus(e.target.value)} placeholder="All statuses"
            options={Object.entries(LEAD_STATUS_LABEL) as [string, string][]} />
        </div>
        <Loadable state={orgs}>{(rows) => (
          <Table rows={rows} rowKey={(r) => r.id} onRowClick={(r) => nav(`/admin/orgs/${r.id}`)} columns={[
            { key: "name", header: "Practice", render: (r) => <><div className="font-medium">{r.name}</div><div className="text-xs text-slate-500">{r.specialty} · {r.provider_count ?? "?"} providers</div></> },
            { key: "lead_status", header: "Status", render: (r) => <><Badge tone="brand">{LEAD_STATUS_LABEL[r.lead_status ?? ""] ?? r.lead_status}</Badge>{r.is_client && <span className="ml-1"><Badge tone="green">Client</Badge></span>}</> },
            { key: "headline", header: "Headline $", className: "text-right", render: (r) => (r.headline_usd ? <strong className="text-emerald-700">{usd(r.headline_usd)}</strong> : "-") },
            { key: "coders", header: "Coder", render: (r) => r.coders ?? "-" }, { key: "sales", header: "Sales rep", render: (r) => r.sales_reps ?? "-" },
            { key: "campaign", header: "Campaign", render: (r) => r.utm_campaign ?? "-" }, { key: "created_at", header: "Signed up", render: (r) => date(r.created_at.slice(0, 10)) }]} />
        )}</Loadable>
      </Card>
    </div>
  );
}
