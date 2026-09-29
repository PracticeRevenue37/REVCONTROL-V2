import { createFileRoute, redirect, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { syncCrm } from "@/lib/crm";
import { useOrgContext } from "@/lib/onboarding";
import { AppShell, btn, ErrorMsg } from "@/components/onboarding/ui";
import { fmtDateTime, moneyRound, period } from "@/lib/audit-format";

const T = "Audits | RCM Audit Platform";
const D = "Run and review your practice revenue audits.";

export const Route = createFileRoute("/app/audits/")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: "/login" });
  },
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
  component: AuditsPage,
});

type Run = { id: string; created_at?: string; period_start?: string; period_end?: string; status?: string; totals?: any };

function AuditsPage() {
  const ctx = useOrgContext();
  const navigate = useNavigate();
  const [runs, setRuns] = useState<Run[] | null>(null);
  const [listErr, setListErr] = useState<string | null>(null);
  const [running, setRunning] = useState<false | "checks" | "summary">(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (ctx.state !== "ready") return;
    supabase
      .from("audit_runs")
      .select("*")
      .eq("org_id", ctx.orgId)
      .order("created_at", { ascending: false })
      .then(({ data, error }) => {
        if (error) setListErr(error.message);
        else setRuns((data ?? []) as Run[]);
      });
  }, [ctx]);

  const run = async () => {
    setErr(null);
    setRunning("checks");
    const { data, error } = await supabase.rpc("start_audit");
    if (error) { setRunning(false); return setErr(error.message); }
    setRunning("summary");
    try {
      await supabase.functions.invoke("generate-narrative", { body: { run_id: String(data) } });
    } catch { /* open the report anyway */ }
    syncCrm();
    setRunning(false);
    navigate({ to: "/app/audits/$runId/report", params: { runId: String(data) } });
  };

  return (
    <AppShell>
      <h1 className="text-3xl font-bold">Audits</h1>
      {ctx.state === "error" && <div className="mt-6"><ErrorMsg msg={ctx.message} /></div>}
      {ctx.state === "ready" && ctx.canEdit && (
        <div className="mt-6 space-y-4">
          {running ? (
            <div role="status" className="flex w-full items-center gap-3 rounded-lg border border-primary/30 bg-primary/5 px-6 py-6 text-lg font-semibold text-primary">
              <Loader2 className="h-6 w-6 animate-spin" aria-hidden /> {running === "summary" ? "Writing your summary…" : "Running 12 audit checks…"}
            </div>
          ) : (
            <button className={btn} onClick={run}>Run my audit</button>
          )}
          <ErrorMsg msg={err} />
        </div>
      )}
      <h2 className="mt-10 text-xl font-semibold">Past audits</h2>
      <div className="mt-4">
        <ErrorMsg msg={listErr} />
        {!runs && !listErr && <p className="text-muted-foreground">Loading…</p>}
        {runs && runs.length === 0 && <p className="text-muted-foreground">No audits yet.</p>}
        {runs && runs.length > 0 && (
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-left text-base">
              <thead className="bg-muted text-sm">
                <tr><th className="p-3">Date</th><th className="p-3">Data period</th><th className="p-3">Status</th><th className="p-3 text-right">Opportunity</th><th className="p-3" /></tr>
              </thead>
              <tbody>
                {runs.map((r) => (
                  <tr key={r.id} className="border-t border-border">
                    <td className="p-3">{fmtDateTime(r.created_at)}</td>
                    <td className="p-3">{period(r.period_start, r.period_end)}</td>
                    <td className="p-3 capitalize">{r.status ?? "—"}</td>
                    <td className="p-3 text-right font-semibold">{r.totals?.headline_usd != null ? moneyRound(r.totals.headline_usd) : "—"}</td>
                    <td className="p-3 text-right">
                      <Link to="/app/audits/$runId/report" params={{ runId: r.id }} className="font-medium text-primary hover:underline">View report</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AppShell>
  );
}
