import { ArrowRight, CheckCircle2, Circle, FileBarChart2, FolderCheck, Wallet, ShieldCheck } from "lucide-react";
import { Link } from "@/lib/router-compat";
import { supabase } from "@/lib/supabase";
import { rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { useAuth } from "@/lib/auth";
import { RUN_STATUS_LABEL, date, usd } from "@/lib/format";
import type { AuditRun, ReportPayload } from "@/types";
import { AuditOverview } from "@/components/report/AuditOverview";
import { practiceScore } from "@/lib/insights";
import { Badge, Card, LinkButton, Loadable } from "@/components/ui";
import { GlassmorphismCta } from "@/components/ui/glassmorphism-cta";

export const STEPS: [string, string, string][] = [
  ["profile", "Practice profile", "/app/onboarding?step=profile"], ["locations", "Locations", "/app/onboarding?step=locations"],
  ["providers", "Providers and payers", "/app/onboarding?step=providers"], ["baa", "Business Associate Agreement", "/app/baa"],
  ["upload", "Upload reports", "/app/upload"], ["questionnaire", "Workflow questions", "/app/questionnaire"], ["run", "Run the audit", "/app/onboarding?step=run"],
];

export function greeting() { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening"; }

export default function Dashboard() {
  const { ctx } = useAuth();
  const status = useAsync(() => rpc<Record<string, boolean>>("onboarding_status"), []);
  const runs = useAsync(async () => {
    if (!ctx?.org_id) return [];
    const { data, error } = await supabase.from("audit_runs").select("*").eq("org_id", ctx.org_id).order("created_at", { ascending: false }).limit(5);
    if (error) throw error;
    return data as AuditRun[];
  }, [ctx?.org_id]);
  const next = STEPS.find(([k]) => status.data && !status.data[k]);
  const latest = runs.data?.find((r) => r.tier === 1 && r.status === "complete");
  const completedSteps = STEPS.filter(([k]) => status.data?.[k]).length;
  const completedAudits = runs.data?.filter((r) => r.status === "complete").length ?? 0;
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
    <div className="audit-dashboard space-y-5">
      <section className="dash-hero">
        <div className="min-w-0">
          <p className="text-sm text-ink-muted">{greeting()}{ctx?.full_name ? `, ${ctx.full_name.split(" ")[0]}` : ""}</p>
          <h1 className="mt-1">Audit overview</h1>
          <p className="mt-2 max-w-xl text-sm text-ink-muted">Track revenue opportunity, audit progress and practice setup for {ctx?.org_name ?? "your practice"} in one secure workspace.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2"><GlassmorphismCta to="/app/upload" label="Upload reports" icon="upload" /><GlassmorphismCta to="/app/assistant" /></div>
      </section>
      <div className="grid gap-3 min-[640px]:grid-cols-2 xl:grid-cols-4">
        <Link to={latest ? `/app/audits/${latest.id}/report` : "/app/audits"} className="dash-metric dash-metric-a">
          <div className="flex items-center justify-between"><span className="dash-metric-icon"><Wallet className="h-5 w-5" /></span><strong>{report.data ? usd(report.data.headline.usd) : "—"}</strong></div>
          <div className="mt-4 flex items-center justify-between gap-2 text-xs"><span>Revenue opportunity</span><span className="text-ink-muted">{report.data ? "Latest report" : "No published report"}</span></div>
        </Link>
        <Link to="/app/audits" className="dash-metric dash-metric-b">
          <div className="flex items-center justify-between"><span className="dash-metric-icon"><FileBarChart2 className="h-5 w-5" /></span><strong>{runs.loading ? "—" : runs.data?.length ?? 0}</strong></div>
          <div className="mt-4 flex items-center justify-between text-xs"><span>Recent audits</span><span className="text-ink-muted">{completedAudits} complete</span></div>
        </Link>
        <Link to={latest ? `/app/audits/${latest.id}/report` : "/app/audits"} className="dash-metric dash-metric-c">
          <div className="flex items-center justify-between"><span className="dash-metric-icon"><ShieldCheck className="h-5 w-5" /></span><strong>{report.data ? practiceScore(report.data).total ?? "—" : "—"}</strong></div>
          <div className="mt-4 flex items-center justify-between text-xs"><span>Practice score</span><span className="text-ink-muted">Out of 100</span></div>
        </Link>
        <Link to="/app/onboarding" className="dash-metric dash-metric-d">
          <div className="flex items-center justify-between"><span className="dash-metric-icon"><FolderCheck className="h-5 w-5" /></span><strong>{status.loading ? "—" : `${completedSteps} / ${STEPS.length}`}</strong></div>
          <div className="mt-4 flex items-center justify-between text-xs"><span>Practice setup</span><span className="text-ink-muted">{next ? `${STEPS.length - completedSteps} remaining` : "Complete"}</span></div>
        </Link>
      </div>
      {report.loading ? <div className="dash-panel text-sm text-ink-muted">Loading audit insights…</div> : report.error ? <Loadable state={report}>{() => null}</Loadable> : report.data && latest ? <AuditOverview p={report.data} runId={latest.id} /> : <section className="dash-panel flex flex-wrap items-center justify-between gap-4"><div><h2 className="text-base">Your audit insights</h2><p className="mt-2 text-sm text-ink-muted">{latest ? "Your published report is not available yet." : "No published revenue audit yet."}</p></div><LinkButton to={latest ? `/app/audits/${latest.id}/status` : "/app/onboarding"}>{latest ? "View audit status" : "Continue setup"}<ArrowRight className="h-4 w-4" /></LinkButton></section>}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(280px,1fr)]">
        <Card title="Recent audits" subtitle="Your latest audit activity" actions={<Link to="/app/audits" className="inline-flex items-center gap-1 text-sm font-medium">All audits <ArrowRight className="h-4 w-4" /></Link>}>
          <Loadable state={runs}>{(rows) => rows.length === 0 ? <p className="py-5 text-sm text-ink-muted">No audits yet. Finish the setup steps and run your free audit.</p> : (
            <ul className="divide-y divide-line">
              {rows.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <div className="font-medium text-ink-heading">Tier {r.tier} {r.tier === 1 ? "revenue audit" : "documentation audit"}</div>
                    <div className="mt-1 text-xs text-ink-muted">{date(r.period_start)} – {date(r.period_end)} · Started {date(r.created_at.slice(0, 10))}</div>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <Badge tone={r.status === "complete" ? "green" : r.status === "failed" ? "amber" : "blue"}>{RUN_STATUS_LABEL[r.status] ?? r.status}</Badge>
                    {r.status === "complete" && r.totals && <span className="font-semibold text-success-700" aria-label="Estimated revenue opportunity">{usd((r.totals as { headline_usd?: number }).headline_usd)}</span>}
                    <Link to={r.status === "complete" ? `/app/audits/${r.id}/report` : r.status === "awaiting_notes" ? `/app/audits/${r.id}/sample` : `/app/audits/${r.id}/status`} className="text-sm font-medium">Open</Link>
                  </div>
                </li>
              ))}
            </ul>
          )}</Loadable>
        </Card>
        <div data-tour="setup-progress"><Card title="Practice setup" subtitle="Complete each step to prepare your audit">
          <Loadable state={status}>{(s) => <>
            <div className="mb-5 h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label="Setup progress" aria-valuenow={completedSteps} aria-valuemin={0} aria-valuemax={STEPS.length}>
              <div className="h-full rounded-full bg-brand-700 transition-all" style={{ width: `${completedSteps / STEPS.length * 100}%` }} />
            </div>
            <ul className="space-y-1 text-sm">
              {STEPS.map(([k, label, to]) => <li key={k}>
                <Link to={to} className="flex min-h-10 items-center gap-3 rounded px-1 py-2 text-ink-heading no-underline hover:bg-slate-50">
                  {s[k] ? <CheckCircle2 className="h-4 w-4 shrink-0 text-success-700" /> : <Circle className="h-4 w-4 shrink-0 text-ink-muted" />}
                  <span className="flex-1">{label}</span><span className="text-xs text-ink-muted">{s[k] ? "Complete" : "Pending"}</span>
                </Link>
              </li>)}
            </ul>
            {next && <div data-tour="next-step"><LinkButton to={next[2]} className="mt-5 w-full whitespace-normal text-center">Continue setup <ArrowRight className="h-4 w-4 shrink-0" /></LinkButton></div>}
          </>}</Loadable>
        </Card></div>
      </div>

    </div>
  );
}
