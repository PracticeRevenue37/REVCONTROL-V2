import { ArrowRight, CheckCircle2, Circle } from "lucide-react";
import { Link } from "@/lib/router-compat";
import { supabase } from "@/lib/supabase";
import { rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { useAuth } from "@/lib/auth";
import { RUN_STATUS_LABEL, date, usd } from "@/lib/format";
import type { AuditRun, ReportPayload } from "@/types";
import { HealthDashboard } from "@/components/report/HealthDashboard";
import { Badge, Card, LinkButton, Loadable, PageHeader } from "@/components/ui";

export const STEPS: [string, string, string][] = [
  ["profile", "Practice profile", "/app/onboarding?step=profile"], ["locations", "Locations", "/app/onboarding?step=locations"],
  ["providers", "Providers and payers", "/app/onboarding?step=providers"], ["baa", "Business Associate Agreement", "/app/baa"],
  ["upload", "Upload reports", "/app/upload"], ["questionnaire", "Workflow questions", "/app/questionnaire"], ["run", "Run the audit", "/app/onboarding?step=run"],
];

export default function Dashboard() {
  const { ctx } = useAuth();
  const status = useAsync(() => rpc<Record<string, boolean>>("onboarding_status"), []);
  const runs = useAsync(async () => {
    const { data, error } = await supabase.from("audit_runs").select("*").eq("org_id", ctx!.org_id).order("created_at", { ascending: false }).limit(5);
    if (error) throw error;
    return data as AuditRun[];
  }, [ctx?.org_id]);
  const next = STEPS.find(([k]) => status.data && !status.data[k]);
  const latest = runs.data?.find((r) => r.tier === 1 && r.status === "complete");
  const report = useAsync(async () => {
    if (!latest) return null;
    const { data, error } = await supabase.from("reports").select("payload").eq("run_id", latest.id).not("published_at", "is", null)
      .is("unpublished_at", null).order("version", { ascending: false }).limit(1);
    if (error) throw error;
    const payload = data?.[0]?.payload as Partial<ReportPayload> | undefined;
    // Narrative-only report rows contain `summary`, not the full audit payload.
    return payload?.meta && payload.headline && Array.isArray(payload.kpis) && Array.isArray(payload.findings)
      ? payload as ReportPayload : null;
  }, [latest?.id]);
  return (
    <div>
      <PageHeader title={`Welcome${ctx?.full_name ? `, ${ctx.full_name.split(" ")[0]}` : ""}`} subtitle={ctx?.org_name} />
      {latest && report.data && <div className="mb-8"><h2 className="mb-3 text-xl">Practice health</h2><HealthDashboard p={report.data} runId={latest.id} /></div>}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Setup progress" className="lg:col-span-1">
          <Loadable state={status}>{(s) => (
            <>
              <ul className="space-y-2 text-sm">
                {STEPS.map(([k, label, to]) => (
                  <li key={k} className="flex items-center gap-2">
                    {s[k] ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <Circle className="h-4 w-4 text-slate-300" />}
                    <Link to={to} className={s[k] ? "text-slate-500 no-underline" : "no-underline"}>{label}</Link>
                  </li>
                ))}
              </ul>
              {next && <LinkButton to={next[2]} className="mt-4 w-full">Next: {next[1]} <ArrowRight className="h-4 w-4" /></LinkButton>}
            </>
          )}</Loadable>
        </Card>
        <Card title="Your audits" className="lg:col-span-2" actions={<Link to="/app/audits" className="text-sm">All audits</Link>}>
          <Loadable state={runs}>{(rows) => rows.length === 0 ? <p className="text-sm text-slate-500">No audits yet. Finish the setup steps and run your free audit.</p> : (
            <ul className="divide-y divide-slate-100">
              {rows.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <div className="font-medium">Tier {r.tier} {r.tier === 1 ? "revenue audit" : "documentation audit"}</div>
                    <div className="text-xs text-slate-500">{date(r.period_start)} – {date(r.period_end)} · started {date(r.created_at.slice(0, 10))}</div>
                  </div>
                  <div className="flex items-center gap-3">
                    <Badge tone={r.status === "complete" ? "green" : r.status === "failed" ? "amber" : "blue"}>{RUN_STATUS_LABEL[r.status] ?? r.status}</Badge>
                    {r.status === "complete" && r.totals && <span className="font-semibold text-brand-800">{usd((r.totals as { headline_usd?: number }).headline_usd)}</span>}
                    <Link to={r.status === "complete" ? `/app/audits/${r.id}/report` : r.status === "awaiting_notes" ? `/app/audits/${r.id}/sample` : `/app/audits/${r.id}/status`} className="text-sm">Open</Link>
                  </div>
                </li>
              ))}
            </ul>
          )}</Loadable>
        </Card>
      </div>
    </div>
  );
}
