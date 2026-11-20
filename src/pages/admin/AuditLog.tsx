import { orgOptionLabel } from "@/components/ui/TestBadge";
import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { ensureStepUp } from "@/lib/security-client";
import { Alert } from "@/components/ui";
import { invoke, rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { downloadCsv } from "@/lib/csv";
import { dateTime } from "@/lib/format";
import { Button, Card, Input, Loadable, PageHeader, Select, Table } from "@/components/ui";

type Row = {
  id: number;
  at: string;
  actor: string | null;
  org: string | null;
  action: string;
  entity: string | null;
  entity_id: string | null;
  ip: string | null;
};
const PAGE = 200;

/** Filter by user, org, action, date; export (PRD 12.3). The table is append-only. */
export default function AuditLog() {
  const [f, setF] = useState({ org: "", action: "", from: "", to: "" });
  const [page, setPage] = useState(0);
  const [integrity, setIntegrity] = useState<string | null>(null);
  const verify = async () => {
    try {
      await ensureStepUp();
      const { data: session } = await supabase.auth.getSession();
      const res = await fetch("/api/public/data-security", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.session?.access_token ?? ""}`,
        },
        body: JSON.stringify({ action: "integrity" }),
      });
      const result = await res.json();
      setIntegrity(res.ok ? result.message : "Integrity verification unavailable.");
    } catch {
      setIntegrity("Please verify your identity and try again.");
    }
  };
  const orgs = useAsync(
    () => invoke<{ id: string; name: string; is_test: boolean }[]>("organizations", { action: "list" }),
    [],
  );
  const args = {
    p_org: f.org || null,
    p_actor: null,
    p_action: f.action || null,
    p_from: f.from || null,
    p_to: f.to || null,
  };
  const log = useAsync(
    () => rpc<Row[]>("admin_audit_log", { ...args, p_limit: PAGE, p_offset: page * PAGE }),
    [f.org, f.action, f.from, f.to, page],
  );
  const exportCsv = async () =>
    downloadCsv(
      "audit-log.csv",
      await rpc<Row[]>("admin_audit_log", { ...args, p_limit: 5000, p_offset: 0 }),
    );
  return (
    <div>
      <PageHeader
        title="Audit log"
        actions={
          <>
            <Button variant="secondary" onClick={verify}>
              Verify log integrity
            </Button>
            <Button variant="secondary" onClick={exportCsv}>
              Export CSV
            </Button>
          </>
        }
      />
      {integrity && <Alert kind="info">{integrity}</Alert>}
      <Card>
        <div className="mb-4 grid gap-2 sm:grid-cols-4">
          <Select
            aria-label="Filter by organization"
            value={f.org}
            onChange={(e) => {
              setPage(0);
              setF({ ...f, org: e.target.value });
            }}
            placeholder="All organizations"
            options={(orgs.data ?? []).map((o) => [o.id, orgOptionLabel(o)] as [string, string])}
          />
          <Input
            aria-label="Action contains"
            placeholder="Action contains..."
            value={f.action}
            onChange={(e) => {
              setPage(0);
              setF({ ...f, action: e.target.value });
            }}
          />
          <Input
            type="date"
            aria-label="From date"
            value={f.from}
            onChange={(e) => {
              setPage(0);
              setF({ ...f, from: e.target.value });
            }}
          />
          <Input
            type="date"
            aria-label="To date"
            value={f.to}
            onChange={(e) => {
              setPage(0);
              setF({ ...f, to: e.target.value });
            }}
          />
        </div>
        <Loadable state={log}>
          {(rows) => (
            <>
              <Table
                rows={rows}
                rowKey={(r) => String(r.id)}
                columns={[
                  { key: "at", header: "When", render: (r) => dateTime(r.at) },
                  { key: "actor", header: "Who", render: (r) => r.actor ?? "-" },
                  { key: "org", header: "Organization", render: (r) => r.org ?? "-" },
                  { key: "action", header: "Action" },
                  {
                    key: "entity",
                    header: "Entity",
                    render: (r) =>
                      r.entity
                        ? `${r.entity}${r.entity_id ? ` ${r.entity_id.slice(0, 8)}` : ""}`
                        : "-",
                  },
                  { key: "ip", header: "IP", render: (r) => r.ip ?? "-" },
                ]}
              />
              <div className="mt-3 flex justify-between">
                <Button variant="secondary" disabled={page === 0} onClick={() => setPage(page - 1)}>
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  disabled={rows.length < PAGE}
                  onClick={() => setPage(page + 1)}
                >
                  Next
                </Button>
              </div>
            </>
          )}
        </Loadable>
      </Card>
    </div>
  );
}
