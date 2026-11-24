import { useState } from "react";
import { AlertTriangle, Check } from "lucide-react";
import { useNavigate } from "@/lib/router-compat";
import { rpc } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import { useAsync } from "@/lib/hooks";
import { date, dateTime } from "@/lib/format";
import { Badge, Button, Card, Loadable, PageHeader, Select, Stat, Table } from "@/components/ui";

export type QueueRow = {
  encounter_id: string;
  run_id: string;
  org_id: string;
  org_name: string;
  provider: string;
  dos: string;
  codes: string;
  review_status: string;
  needs_attention: boolean;
  open_findings: number;
  total_findings: number;
  run_created: string;
  due_at: string;
  second_review: boolean;
  is_test: boolean;
};

/** Assigned encounters, oldest run first, needs-human-attention first (PRD 9.7, 12.3). */
export default function QaQueue() {
  const nav = useNavigate();
  const q = useAsync(() => rpc<QueueRow[]>("qa_coder_queue"), []);
  const metrics = useAsync(
    () =>
      rpc<{
        days: number;
        completed: number;
        active_seconds: number;
        decisions: number;
        accepted: number;
      }>("qa_personal_metrics"),
    [],
  );
  // Practices assigned to this coder (own org + org_assignments), so the
  // dropdown lists them even when nothing is queued.
  const assigned = useAsync(async () => {
    const { data: me } = await supabase.auth.getUser();
    const uid = me.user?.id;
    if (!uid) return [] as { id: string; name: string; is_test: boolean }[];
    const [{ data: prof }, { data: assigns }] = await Promise.all([
      supabase.from("profiles").select("org_id").eq("id", uid).maybeSingle(),
      supabase.from("org_assignments").select("org_id").eq("user_id", uid),
    ]);
    const ids = [
      ...new Set(
        [prof?.org_id, ...(assigns ?? []).map((a) => a.org_id)].filter((v): v is string => !!v),
      ),
    ];
    if (!ids.length) return [];
    const { data: orgs, error } = await supabase
      .from("organizations")
      .select("id,name,is_test")
      .in("id", ids);
    if (error) throw error;
    return orgs ?? [];
  }, []);
  const [org, setOrg] = useState("");
  const [attention, setAttention] = useState(false);
  return (
    <div>
      <PageHeader
        title="QA queue"
        subtitle="Accept, edit or reject every AI finding. Reasons are required for Edit and Reject."
      />
      <Loadable state={metrics}>
        {(m) => (
          <div className="mb-5 grid gap-3 sm:grid-cols-3">
            <Stat label="Completed encounters" value={String(m.completed)} hint="Last 30 days" />
            <Stat
              label="Active review time"
              value={`${Math.round(m.active_seconds / 60)} min`}
              hint="Last 30 days"
            />
            <Stat
              label="Personal agreement"
              value={
                m.decisions
                  ? `${((100 * m.accepted) / m.decisions).toFixed(1)}%`
                  : "No reviews in the last 30 days"
              }
              hint={`${m.accepted}/${m.decisions} first decisions · 30 days`}
            />
          </div>
        )}
      </Loadable>
      <Card>
        <Loadable state={q}>
          {(rows) => {
            const waiting = new Map<string, number>();
            for (const r of rows) waiting.set(r.org_id, (waiting.get(r.org_id) ?? 0) + 1);
            const names = new Map<string, string>();
            for (const a of assigned.data ?? [])
              names.set(a.id, `${a.name}${a.is_test ? " · TEST" : ""}`);
            for (const r of rows)
              names.set(r.org_id, `${r.org_name}${r.is_test ? " · TEST" : ""}`);
            const orgs = [...names.entries()].map(
              ([id, name]) => [id, `${name} · ${waiting.get(id) ?? 0} waiting`] as [string, string],
            );
            const list = rows.filter(
              (r) => (!org || r.org_id === org) && (!attention || r.needs_attention),
            );
            return (
              <>
                <div className="ui-filter-row">
                  <Select
                    aria-label="Filter by practice"
                    className="max-w-xs"
                    value={org}
                    onChange={(e) => setOrg(e.target.value)}
                    placeholder="All practices"
                    options={orgs}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    aria-pressed={attention}
                    onClick={() => setAttention((v) => !v)}
                  >
                    {attention ? (
                      <Check size={16} aria-hidden />
                    ) : (
                      <AlertTriangle size={16} aria-hidden />
                    )}
                    Needs human attention only
                  </Button>
                </div>
                <Table
                  rows={list}
                  rowKey={(r) => r.encounter_id}
                  onRowClick={(r) => nav(`/admin/qa/${r.encounter_id}`)}
                  empty="No encounters are waiting for review. Items appear here when a Tier 2 audit finishes its AI chart review for one of your assigned practices."
                  columns={[
                    {
                      key: "org_name",
                      header: "Practice",
                      render: (r) => (
                        <>
                          {r.org_name} {r.is_test && <Badge tone="gray">TEST</Badge>}
                        </>
                      ),
                    },
                    { key: "provider", header: "Provider" },
                    { key: "dos", header: "DOS", render: (r) => date(r.dos) },
                    {
                      key: "due",
                      header: "Due · 3 business days",
                      render: (r) => (
                        <>
                          {dateTime(r.due_at)}{" "}
                          <Badge tone={new Date(r.due_at).getTime() < Date.now() ? "red" : "gray"}>
                            {new Date(r.due_at).getTime() < Date.now() ? "Overdue" : "Due"}
                          </Badge>
                          {r.second_review && <Badge tone="amber">Second review</Badge>}
                        </>
                      ),
                    },
                    { key: "codes", header: "Billed" },
                    {
                      key: "status",
                      header: "Status",
                      render: (r) => (
                        <span className="flex gap-1">
                          {r.review_status === "ai_failed" ? (
                            <Badge tone="red">AI unavailable</Badge>
                          ) : (
                            <Badge tone="blue">AI done</Badge>
                          )}
                          {r.needs_attention && <Badge tone="amber">Needs attention</Badge>}
                        </span>
                      ),
                    },
                    {
                      key: "open",
                      header: "Open / total",
                      render: (r) => `${r.open_findings} / ${r.total_findings}`,
                    },
                    {
                      key: "run_created",
                      header: "Run started",
                      render: (r) => dateTime(r.run_created),
                    },
                  ]}
                />
              </>
            );
          }}
        </Loadable>
      </Card>
    </div>
  );
}
