import { useState } from "react";
import { AlertTriangle, Check } from "lucide-react";
import { useNavigate } from "@/lib/router-compat";
import { rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { date, dateTime } from "@/lib/format";
import { Badge, Card, Checkbox, Loadable, PageHeader, Select, Table } from "@/components/ui";

export type QueueRow = { encounter_id: string; run_id: string; org_id: string; org_name: string; provider: string; dos: string; codes: string;
  review_status: string; needs_attention: boolean; open_findings: number; total_findings: number; run_created: string };

/** Assigned encounters, oldest run first, needs-human-attention first (PRD 9.7, 12.3). */
export default function QaQueue() {
  const nav = useNavigate();
  const q = useAsync(() => rpc<QueueRow[]>("qa_queue"), []);
  const [org, setOrg] = useState("");
  const [attention, setAttention] = useState(false);
  return (
    <div>
      <PageHeader title="QA queue" subtitle="Accept, edit or reject every AI finding. Reasons are required for Edit and Reject." />
      <Card>
        <Loadable state={q}>{(rows) => {
          const orgs = [...new Map(rows.map((r) => [r.org_id, r.org_name])).entries()];
          const list = rows.filter((r) => (!org || r.org_id === org) && (!attention || r.needs_attention));
          return (
            <>
              <div className="ui-filter-row">
                <Select className="max-w-xs" value={org} onChange={(e) => setOrg(e.target.value)} placeholder="All practices" options={orgs} />
                <button type="button" className="ui-filter-chip" aria-pressed={attention} onClick={() => setAttention((v) => !v)}>
                  {attention ? <Check size={16} aria-hidden /> : <AlertTriangle size={16} aria-hidden />}Needs human attention only
                </button>
              </div>
              <Table rows={list} rowKey={(r) => r.encounter_id} onRowClick={(r) => nav(`/admin/qa/${r.encounter_id}`)} empty="Queue is empty." columns={[
                { key: "org_name", header: "Practice" }, { key: "provider", header: "Provider" }, { key: "dos", header: "DOS", render: (r) => date(r.dos) },
                { key: "codes", header: "Billed" },
                { key: "status", header: "Status", render: (r) => <span className="flex gap-1">
                  {r.review_status === "ai_failed" ? <Badge tone="red">AI unavailable</Badge> : <Badge tone="blue">AI done</Badge>}
                  {r.needs_attention && <Badge tone="amber">Needs attention</Badge>}</span> },
                { key: "open", header: "Open / total", render: (r) => `${r.open_findings} / ${r.total_findings}` },
                { key: "run_created", header: "Run started", render: (r) => dateTime(r.run_created) }]} />
            </>
          );
        }}</Loadable>
      </Card>
    </div>
  );
}
