import { createFileRoute } from "@tanstack/react-router";
import { Badge, Card, Loadable, PageHeader } from "@/components/ui";
import { rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { dateTime } from "@/lib/format";
import {
  CONNECTION_STATUS,
  ERROR_TEXT,
  FHIR_VENDORS,
  type ConnectionStatus,
} from "@/lib/connections";

type Row = {
  id: string;
  org_id: string;
  org_name: string;
  is_test: boolean;
  type: string;
  vendor: string;
  status: ConnectionStatus;
  last_sync_at: string | null;
  last_error: string | null;
  last_run_status: string | null;
  last_run_files: number | null;
};

function AdminConnections() {
  const q = useAsync(() => rpc<Row[]>("admin_connections"), []);
  return (
    <div className="space-y-4">
      <PageHeader
        title="Data connections"
        subtitle="Every practice feed. Problems are listed first."
      />
      <Card title="All connections">
        <Loadable state={q}>
          {(rows) =>
            rows.length === 0 ? (
              <div className="space-y-2 py-4 text-sm">
                <p>
                  No practice has connected a data feed yet. When a practice connects its PM system
                  (for example Nextech) or sets up automatic file delivery, its feed, last sync time
                  and any problems will appear here.
                </p>
                <p>Practices currently share data by secure file upload.</p>
              </div>
            ) : (
              <div className="ui-table-scroll overflow-x-auto">
                <table className="ui-table min-w-full">
                  <thead>
                    <tr>
                      <th className="th">Practice</th>
                      <th className="th">Connection</th>
                      <th className="th">Status</th>
                      <th className="th">Last sync</th>
                      <th className="th">Last run</th>
                      <th className="th">Problem</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => {
                      const [label, tone] = CONNECTION_STATUS[r.status];
                      return (
                        <tr key={r.id}>
                          <td className="td">
                            {r.org_name}
                            {r.is_test && (
                              <>
                                {" "}
                                <Badge tone="blue">TEST</Badge>
                              </>
                            )}
                          </td>
                          <td className="td">
                            {r.type === "sftp"
                              ? "Drop folder"
                              : r.type === "clearinghouse"
                                ? `Clearinghouse · ${r.vendor}`
                                : `FHIR · ${FHIR_VENDORS[r.vendor] ?? r.vendor}`}
                          </td>
                          <td className="td">
                            <Badge tone={tone}>{label}</Badge>
                          </td>
                          <td className="td text-xs">
                            {r.last_sync_at ? dateTime(r.last_sync_at) : "Never"}
                          </td>
                          <td className="td text-xs">
                            {r.last_run_status
                              ? `${r.last_run_status} · ${r.last_run_files ?? 0} files`
                              : "-"}
                          </td>
                          <td className="td text-xs">
                            {r.last_error
                              ? `${ERROR_TEXT[r.last_error] ?? "Sync problem"} (${r.last_error})`
                              : "-"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
          }
        </Loadable>
      </Card>
    </div>
  );
}

const T = "Data connections · REVCONTROL",
  D = "REVCONTROL: status of every practice data feed, problems first.";
export const Route = createFileRoute("/admin/connections")({
  head: () => ({
    meta: [
      { title: T },
      { name: "description", content: D },
      { property: "og:title", content: T },
      { property: "og:description", content: D },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminConnections,
});
