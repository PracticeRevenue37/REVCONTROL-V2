import { createFileRoute } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth";
import { Navigate, Link } from "@/lib/router-compat";
import { ShieldCheck } from "lucide-react";
import { useAsync } from "@/lib/hooks";
import { supabase } from "@/lib/supabase";
import { Loadable } from "@/components/ui";
import { FailedSignIns } from "@/components/admin/FailedSignIns";

type ErrRow = { at: string; source: string; fn: string; code: string; org_id: string | null };
function ServerErrors() {
  const rows = useAsync(async () => {
    const r = await supabase
      .from("server_errors")
      .select("at,source,fn,code,org_id")
      .gte("at", new Date(Date.now() - 864e5).toISOString())
      .order("at", { ascending: false })
      .limit(200);
    if (r.error) throw new Error("Server error log unavailable");
    return r.data as ErrRow[];
  }, []);
  return (
    <section className="control-panel" aria-labelledby="server-errors-h">
      <h2 id="server-errors-h">Server errors · last 24 hours</h2>
      <Loadable state={rows}>
        {(d) =>
          d.length === 0 ? (
            <p className="control-caption mt-3">No server errors recorded in the last 24 hours.</p>
          ) : (
            <>
              <p className="mt-3 font-semibold" role="status">
                {d.length} error{d.length === 1 ? "" : "s"} recorded
                {d.length >= 200 ? " (showing latest 200)" : ""}
              </p>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr>
                      <th className="text-left">Time (UTC)</th>
                      <th className="text-left">Source</th>
                      <th className="text-left">Function</th>
                      <th className="text-left">Code</th>
                      <th className="text-left">Org</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.map((r, i) => (
                      <tr key={i}>
                        <td>{r.at.slice(0, 19).replace("T", " ")}</td>
                        <td>{r.source}</td>
                        <td>{r.fn}</td>
                        <td>{r.code}</td>
                        <td>{r.org_id ? r.org_id.slice(0, 8) : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )
        }
      </Loadable>
    </section>
  );
}
export const Route = createFileRoute("/admin/security")({
  head: () => ({
    meta: [
      { title: "Security center · REVCONTROL" },
      {
        name: "description",
        content: "REVCONTROL: Administrative security monitoring and access review.",
      },
      { property: "og:title", content: "Security center · REVCONTROL" },
      {
        property: "og:description",
        content: "REVCONTROL: Administrative security monitoring and access review.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: SecurityCenter,
});
function SecurityCenter() {
  const { ctx } = useAuth();
  if (!ctx) return null;
  if (ctx.role !== "admin") return <Navigate to="/admin/orgs" replace />;
  if (ctx.mfa_required !== false && ctx.aal !== "aal2") return <Navigate to="/mfa" replace />;
  return (
    <div className="control-center">
      <div className="control-header">
        <div>
          <p>Administration / Security</p>
          <h1>Security center</h1>
        </div>
        <ShieldCheck />
      </div>
      <ServerErrors />
      <FailedSignIns />
      <section className="control-panel">
        <h2>Security event monitoring not connected</h2>
        <p className="control-caption mt-3">
          Failed login history, suspicious alert detection and account-lock telemetry are not
          available from the current application records.
        </p>
        <div className="control-dialog-actions">
          <Link to="/admin/users">Review users and MFA</Link>
          <Link to="/admin/audit-log">Review audit log</Link>
        </div>
      </section>
    </div>
  );
}
