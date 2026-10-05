import { ArrowRight, CheckCircle2, Circle, ClipboardCheck, FileBarChart2, FolderCheck } from "lucide-react";
import { Link } from "@/lib/router-compat";
import { supabase } from "@/lib/supabase";
import { rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { useAuth } from "@/lib/auth";
import { RUN_STATUS_LABEL, date, usd } from "@/lib/format";
import type { AuditRun, ReportPayload } from "@/types";
import { HealthDashboard } from "@/components/report/HealthDashboard";
import { Badge, Card, LinkButton, Loadable, PageHeader } from "@/components/ui";
import { GlassmorphismCta } from "@/components/ui/glassmorphism-cta";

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
    <div className="space-y-7">
      <PageHeader title={`Welcome${ctx?.full_name ? `, ${ctx.full_name.split(" ")[0]}` : ""}`} subtitle={ctx?.org_name} actions={<div className="flex flex-wrap items-center gap-2"><GlassmorphismCta to="/app/upload" label="Upload reports" icon="upload" /><GlassmorphismCta to="/app/assistant" /></div>} />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Link to="/app/onboarding" className="group flex min-h-32 flex-col justify-between rounded-md border border-line bg-white p-4 no-underline shadow-sm hover:border-brand-200">
          <span className="flex items-center justify-between text-sm font-medium text-ink-muted">Setup progress <FolderCheck className="h-5 w-5 text-brand-600" /></span>
          <span className="font-serif text-3xl font-semibold text-ink-heading">{status.loading ? "—" : `${completedSteps} / ${STEPS.length}`}</span>
          <span className="text-xs text-ink-muted">{status.data ? (next ? `Steps complete · ${STEPS.length - completedSteps} left` : "All steps complete") : "Practice checklist"}</span>
        </Link>
        <Link to="/app/audits" className="group flex min-h-32 flex-col justify-between rounded-md border border-line bg-white p-4 no-underline shadow-sm hover:border-brand-200">
          <span className="flex items-center justify-between text-sm font-medium text-ink-muted">Total audits <FileBarChart2 className="h-5 w-5 text-brand-600" /></span>
          <span className="font-serif text-3xl font-semibold text-ink-heading">{runs.loading ? "—" : runs.data?.length ?? 0}</span>
          <span className="text-xs text-ink-muted">Recent audit history</span>
        </Link>
        <Link to="/app/audits" className="group flex min-h-32 flex-col justify-between rounded-md border border-line bg-white p-4 no-underline shadow-sm hover:border-brand-200">
          <span className="flex items-center justify-between text-sm font-medium text-ink-muted">Completed audits <ClipboardCheck className="h-5 w-5 text-brand-600" /></span>
          <span className="font-serif text-3xl font-semibold text-ink-heading">{runs.loading ? "—" : completedAudits}</span>
          <span className="text-xs text-ink-muted">In recent history</span>
        </Link>
        <div className="flex min-h-32 flex-col justify-between rounded-md border border-line bg-white p-4 shadow-sm">
          <span className="text-sm font-medium text-ink-muted">Latest revenue audit</span>
          <span className="font-serif text-xl font-semibold text-ink-heading">{runs.loading ? "Loading…" : latest ? "Complete" : "Not available"}</span>
          <span className="text-xs text-ink-muted">{latest ? `${date(latest.period_start)} – ${date(latest.period_end)}` : "No completed revenue audit yet"}</span>
        </div>
      </div>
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
      {latest && report.data && <section className="border-t border-line pt-7"><h2 className="mb-4 text-xl">Practice health</h2><HealthDashboard p={report.data} runId={latest.id} /></section>}
    </div>
  );
}
