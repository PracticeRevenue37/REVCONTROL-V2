import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { MoreHorizontal, Search, Filter, ArrowRight, CheckCircle2, Circle, FileBarChart2, FolderCheck, Wallet, ShieldCheck } from "lucide-react";
import { Link } from "@/lib/router-compat";
import { supabase } from "@/lib/supabase";
import { rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { useAuth } from "@/lib/auth";
import { RUN_STATUS_LABEL, date, usd } from "@/lib/format";
import type { AuditRun, ReportPayload } from "@/types";
import { AuditOverview } from "@/components/report/AuditOverview";
import { practiceScore } from "@/lib/insights";
import { Button, Card, LinkButton, Loadable, Spinner } from "@/components/ui";
import { BUCKET_LABEL } from "@/lib/format";
import { MetricInfo } from "@/components/ui/MetricInfo";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useNavigate } from "@/lib/router-compat";

export const STEPS: [string, string, string][] = [
  ["profile", "Practice profile", "/app/onboarding?step=profile"], ["locations", "Locations", "/app/onboarding?step=locations"],
  ["providers", "Providers and payers", "/app/onboarding?step=providers"], ["baa", "Business Associate Agreement", "/app/baa"],
  ["upload", "Upload reports", "/app/upload"], ["questionnaire", "Workflow questions", "/app/questionnaire"], ["run", "Run the audit", "/app/onboarding?step=run"],
];

export function greeting() { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening"; }

export default function Dashboard() {
  const { ctx } = useAuth();
  const nav = useNavigate();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [selected, setSelected] = useState<string[]>([]);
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
  const auditUrl = (r: AuditRun) => r.status === "complete" ? `/app/audits/${r.id}/report` : r.status === "awaiting_notes" ? `/app/audits/${r.id}/sample` : `/app/audits/${r.id}/status`;
  const visibleRuns = (runs.data ?? []).filter(r => (filter === "all" || r.status === filter) && `Tier ${r.tier} ${RUN_STATUS_LABEL[r.status] ?? r.status} ${date(r.period_start)} ${date(r.period_end)}`.toLowerCase().includes(search.toLowerCase()));
  const buckets = report.data ? Object.entries(report.data.headline.buckets).filter(([,value]) => value > 0) : [];
  const setup = <div data-tour="setup-progress"><Card title={completedSteps === STEPS.length ? <span className="audit-setup-success"><CheckCircle2 size={18} />Practice setup complete · 7/7</span> : "Practice setup"} subtitle={completedSteps === STEPS.length ? undefined : "Audit readiness"}><Loadable state={status}>{s => <><progress className="reference-progress" value={completedSteps} max={STEPS.length} aria-label="Setup progress" />{completedSteps === STEPS.length ? <LinkButton to="/app/onboarding" variant="ghost" className="mt-3">Review setup <ArrowRight size={14} /></LinkButton> : <><div className="mt-3 flex justify-between text-xs"><strong>{completedSteps} completed</strong><span>{STEPS.length} steps</span></div><ul className="reference-setup">{STEPS.map(([key,label,to]) => <li key={key}><Link to={to}>{s[key] ? <CheckCircle2 size={15} /> : <Circle size={15} />}<span>{label}</span><span>{s[key] ? "Complete" : "Pending"}</span></Link></li>)}</ul>{next && <div data-tour="next-step"><LinkButton to={next[2]} className="mt-4 w-full">Continue setup <ArrowRight size={14} /></LinkButton></div>}</>}</>}</Loadable></Card></div>;
  return <div className="audit-dashboard">
    <section className="dash-hero"><div><h1>{greeting()}{ctx?.full_name ? `, ${ctx.full_name.split(" ")[0]}` : ""}</h1><p className="mt-2 text-sm">Audit overview · {ctx?.org_name ?? "Your practice"}</p></div><LinkButton to="/app/upload">Upload reports <ArrowRight size={16} /></LinkButton></section>
    <div className="reference-overview">
<section className="dash-panel reference-balance"><p>Revenue opportunity</p><strong>{report.data ? usd(report.data.headline.usd) : "—"}</strong><small>{report.data ? "Latest published audit · USD" : "No published report"}</small><div className="reference-balance-actions"><LinkButton to={latest ? `/app/audits/${latest.id}/report` : "/app/audits"}>View report <ArrowRight size={14} /></LinkButton><LinkButton to="/app/assistant" variant="secondary">Audit Guide</LinkButton></div><div className="reference-inner"><h3>Opportunity areas</h3>{buckets.length ? buckets.slice(0,4).map(([key,value]) => <div className="reference-bucket" key={key}><span>{BUCKET_LABEL[key] ?? key.replaceAll("_"," ")}</span><strong>{usd(value)}</strong></div>) : <p className="text-xs text-ink-muted">Available after your report is published.</p>}</div></section>
      <div className="reference-stats">
        <Link to={latest ? `/app/audits/${latest.id}/report` : "/app/audits"} className="dash-metric dash-metric-a"><div className="reference-stat-title"><span>Revenue opportunity <MetricInfo text="Estimated opportunity from the latest published audit; categories may overlap." /></span><span className="dash-metric-icon"><Wallet size={17} /></span></div><strong>{report.data ? usd(report.data.headline.usd) : "—"}</strong><span className="reference-stat-note">{report.data ? "Latest report" : "No published report"}</span></Link>
        <Link to="/app/audits" className="dash-metric"><div className="reference-stat-title"><span>Recent audits <MetricInfo text="The five most recently started audits for your practice." /></span><span className="dash-metric-icon"><FileBarChart2 size={17} /></span></div><strong>{runs.loading ? "—" : runs.data?.length ?? 0}</strong><span className="reference-stat-note">{completedAudits} complete · latest 5</span></Link>
        <Link to={latest ? `/app/audits/${latest.id}/report` : "/app/audits"} className="dash-metric"><div className="reference-stat-title"><span>Practice score <MetricInfo text="Overall health score out of 100 from available audit evidence." /></span><span className="dash-metric-icon"><ShieldCheck size={17} /></span></div><strong>{report.data ? practiceScore(report.data).total ?? "—" : "—"}</strong><span className="reference-stat-note">Out of 100</span></Link>
        <Link to="/app/onboarding" className="dash-metric"><div className="reference-stat-title"><span>Practice setup <MetricInfo text="Completed readiness steps out of seven." /></span><span className="dash-metric-icon"><FolderCheck size={17} /></span></div><strong>{status.loading ? "—" : `${completedSteps} / ${STEPS.length}`}</strong><span className="reference-stat-note">{next ? `${STEPS.length - completedSteps} remaining` : "Complete"}</span></Link>
      </div>
      <section className="dash-panel reference-chart"><h2 className="text-base">Collections trend <MetricInfo text="Monthly billed charges compared with received payments, shown separately." /></h2><p className="mt-1 text-xs text-ink-muted">Charges and payments by month</p><div className="reference-inner"><div className="reference-chart-legend"><span><i />Charges</span><span><i />Payments</span></div>{report.loading ? <div className="h-52"><Spinner label="Loading audit insights…" /></div> : report.error ? <Loadable state={report}>{() => null}</Loadable> : report.data?.revenue_cycle?.collections_trend?.length ? <div className="h-52"><ResponsiveContainer><BarChart data={report.data.revenue_cycle.collections_trend} margin={{left:-25,right:0}}><defs><pattern id="collections-charge-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="5" height="5" fill="var(--workspace-soft)" /><line x1="0" y1="0" x2="0" y2="5" stroke="var(--workspace-accent)" strokeWidth="3" /></pattern></defs><CartesianGrid vertical={false} stroke="var(--workspace-line)" strokeDasharray="3 3" /><XAxis dataKey="month" minTickGap={24} tick={{fontSize:10,fill:"var(--workspace-muted)"}} axisLine={false} tickLine={false} /><YAxis tick={{fontSize:10,fill:"var(--workspace-muted)"}} tickFormatter={v => `${v/1000}k`} axisLine={false} tickLine={false} /><Tooltip formatter={v => usd(v)} contentStyle={{background:"var(--workspace-surface)",color:"var(--workspace-ink)",border:"0",borderRadius:16}} /><Bar dataKey="charges" name="Charges" fill="url(#collections-charge-hatch)" radius={[5,5,0,0]} maxBarSize={20} /><Bar dataKey="payments" name="Payments" fill="var(--workspace-ink)" radius={[5,5,0,0]} maxBarSize={20} /></BarChart></ResponsiveContainer></div> : <div className="audit-chart-empty"><FileBarChart2 size={24} /><p>No published collections data yet</p><LinkButton to="/app/upload" variant="ghost">Upload reports <ArrowRight size={14} /></LinkButton></div>}</div></section>
      <div className="reference-activities"><Card title="Recent audits" actions={<div className="reference-table-tools"><label className="reference-table-search"><Search size={16} /><input aria-label="Search recent audits" placeholder="Search" value={search} onChange={e => setSearch(e.target.value)} /></label><DropdownMenu><DropdownMenuTrigger asChild><Button variant="secondary" aria-label="Filter recent audits"><Filter size={15} />{filter === "all" ? "Filter" : RUN_STATUS_LABEL[filter] ?? filter}</Button></DropdownMenuTrigger><DropdownMenuContent>{["all","complete","running","failed","awaiting_notes"].map(value => <DropdownMenuItem key={value} onSelect={() => setFilter(value)}>{value === "all" ? "All statuses" : RUN_STATUS_LABEL[value] ?? value}</DropdownMenuItem>)}</DropdownMenuContent></DropdownMenu></div>}><Loadable state={runs}>{rows => rows.length ? <><div className="ui-table-scroll"><table className="ui-table"><thead><tr><th><input type="checkbox" aria-label="Select all visible audits" checked={visibleRuns.length > 0 && visibleRuns.every(r => selected.includes(r.id))} onChange={e => setSelected(e.target.checked ? visibleRuns.map(r => r.id) : [])} /></th><th>Audit</th><th>Period</th><th>Opportunity</th><th>Status</th><th>Started</th><th /></tr></thead><tbody>{visibleRuns.map(r => <tr key={r.id} data-selected={selected.includes(r.id)}><td><input type="checkbox" aria-label={`Select Tier ${r.tier} audit from ${date(r.created_at.slice(0,10))}`} checked={selected.includes(r.id)} onChange={e => setSelected(ids => e.target.checked ? [...ids,r.id] : ids.filter(id => id !== r.id))} /></td><td><Link to={auditUrl(r)} className="inline-flex items-center gap-2"><FileBarChart2 size={15} />Tier {r.tier} audit</Link></td><td>{date(r.period_start)} – {date(r.period_end)}</td><td>{r.status === "complete" && r.totals ? usd((r.totals as {headline_usd?:number}).headline_usd) : "—"}</td><td><span className="reference-status" data-status={r.status}><i />{RUN_STATUS_LABEL[r.status] ?? r.status}</span></td><td>{date(r.created_at.slice(0,10))}</td><td><DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" aria-label={`Actions for Tier ${r.tier} audit`}><MoreHorizontal size={18} /></Button></DropdownMenuTrigger><DropdownMenuContent><DropdownMenuItem onSelect={() => nav(auditUrl(r))}>Open audit</DropdownMenuItem><DropdownMenuItem onSelect={() => nav(`/app/audits/${r.id}/status`)}>View status</DropdownMenuItem></DropdownMenuContent></DropdownMenu></td></tr>)}</tbody></table></div>{visibleRuns.length === 0 && <p className="py-6 text-sm text-ink-muted">No audits match your search.</p>}{selected.length > 0 && <p className="mt-3 text-xs text-ink-muted">{selected.length} selected <Button variant="ghost" onClick={() => setSelected([])}>Clear</Button></p>}</> : <p className="py-6 text-sm text-ink-muted">No audits yet. Complete your setup to start.</p>}</Loadable><LinkButton to="/app/audits" variant="ghost" className="mt-3">All audits <ArrowRight size={14} /></LinkButton></Card></div>
      <div className="reference-details">{report.data && latest ? <AuditOverview p={report.data} runId={latest.id} omitCollections dashboard setup={setup} /> : <section className="dash-panel"><h2 className="text-base">Your audit insights</h2><p className="mt-2 text-sm text-ink-muted">{latest ? "Your published report is not available yet." : "No published revenue audit yet."}</p><LinkButton className="mt-4" to={latest ? `/app/audits/${latest.id}/status` : "/app/onboarding"}>{latest ? "View audit status" : "Continue setup"}<ArrowRight size={14} /></LinkButton></section>}{!report.data && setup}</div>
    </div>
  </div>;
}
