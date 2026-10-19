import { useState, type ReactNode } from "react";
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowUpRight, Download, FileBarChart2 } from "lucide-react";
import { Button, LinkButton } from "@/components/ui";
import { BUCKET_LABEL, usd } from "@/lib/format";
import { practiceScore } from "@/lib/insights";
import type { ReportPayload } from "@/types";
import { MetricInfo } from "@/components/ui/MetricInfo";
import { OpportunityChart } from "./OpportunityChart";
import { useNavigate } from "@/lib/router-compat";
import { scoreDisplayBand } from "@/lib/score-display";

const COLORS = ["var(--dash-chart-a)", "var(--dash-chart-b)", "var(--dash-chart-c)", "var(--dash-chart-d)", "var(--dash-chart-e)"];
const tooltipStyle = { background: "var(--dash-surface)", border: "1px solid var(--dash-line)", borderRadius: 8, color: "var(--dash-ink)" };
function Panel({ title, subtitle, action, children, className = "" }: { title: string; subtitle?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={`dash-panel ${className}`}><header className="audit-panel-header"><div><h2 className="text-sm">{title} <MetricInfo text={subtitle ?? title} /></h2>{subtitle && <p className="mt-1 text-xs text-ink-muted">{subtitle}</p>}</div>{action}</header><div className="audit-panel-content">{children}</div></section>;
}
function EmptyChart() { return <div className="audit-chart-empty"><FileBarChart2 size={24} /><p>No data in this report yet</p><LinkButton to="/app/upload" variant="ghost">Upload reports <ArrowUpRight size={14} /></LinkButton></div>; }
function Donut({ data, center, label, currency = false }: { data: { name: string; value: number }[]; center: string; label: string; currency?: boolean }) {
  const [active, setActive] = useState<number | null>(null);
  const total = data.reduce((sum, d) => sum + d.value, 0);
  if (!total) return <EmptyChart />;
  return <div className="audit-donut"><ul className="audit-donut-legend">{data.map((d, i) => <li key={d.name} onMouseEnter={() => setActive(i)} onMouseLeave={() => setActive(null)}><button type="button" onFocus={() => setActive(i)} onBlur={() => setActive(null)} onClick={() => setActive(active === i ? null : i)} aria-label={`${d.name}: ${currency ? usd(d.value) : d.value}, ${Math.round(d.value / total * 100)} percent`} className={active === i ? "is-active" : ""}><span className={`dash-dot dash-dot-${i % 5}`} /><span className="audit-legend-label" title={d.name}>{d.name}</span><span className="tabular">{currency ? usd(d.value) : d.value.toLocaleString()} <small>· {Math.round(d.value / total * 100)}%</small></span></button></li>)}</ul><div className="audit-donut-plot"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={data} dataKey="value" cx={80} cy={80} startAngle={90} endAngle={-270} innerRadius={56} outerRadius={72} isAnimationActive={false} paddingAngle={3} stroke="none" onMouseEnter={(_, i) => setActive(i)} onMouseLeave={() => setActive(null)}>{data.map((d, i) => <Cell key={d.name} fill={COLORS[i % COLORS.length]} opacity={active === null || active === i ? 1 : .3} />)}</Pie><Tooltip contentStyle={tooltipStyle} formatter={v => currency ? usd(v) : v} /></PieChart></ResponsiveContainer><div className="audit-donut-center"><strong>{active === null ? center : currency ? usd(data[active]?.value) : data[active]?.value}</strong><span>{active === null ? label : data[active]?.name}</span></div></div></div>;
}
export function AuditOverview({ p, runId, omitCollections = false, dashboard = false, setup }: { p: ReportPayload; runId: string; omitCollections?: boolean; dashboard?: boolean; setup?: ReactNode }) {
  const score = practiceScore(p);
  const nav = useNavigate();
  const severity = ["Critical", "High", "Medium", "Low"].map(name => ({ name, value: p.findings.filter(f => f.severity === name.toLowerCase()).length }));
  const ar = (p.revenue_cycle?.ar_buckets ?? []).map(b => ({ name: b.bucket, value: b.balance }));
  const buckets = Object.entries(p.headline.buckets).filter(([, value]) => value > 0).map(([key, value]) => ({ name: BUCKET_LABEL[key] ?? key.replaceAll("_", " "), value }));
  const trend = p.revenue_cycle?.collections_trend ?? [];
  const exportData = () => {
    const csv = ["Revenue opportunity,USD", ...buckets.map(b => `"${b.name.replaceAll('"', '""')}",${b.value}`)].join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const a = document.createElement("a"); a.href = url; a.download = "audit-opportunities.csv"; a.click(); URL.revokeObjectURL(url);
  };
  return <div className={dashboard ? "audit-insight-rows" : "dash-chart-grid"}>
    <Panel title="Finding severity" subtitle="Latest published audit" className="dash-severity"><Donut data={severity} center={String(p.findings.length)} label="findings" /></Panel>
    <Panel title="A/R aging" subtitle="Outstanding balances" className="dash-aging"><Donut data={ar} center={usd(p.revenue_cycle?.total_ar)} label="total A/R" currency /></Panel>
    {!omitCollections && <Panel title="Collections trend" subtitle="Charges and payments by month" className="dash-trend"><div className="mb-3 flex gap-4 text-xs text-ink-muted"><span className="flex items-center gap-2"><i className="dash-dot dash-dot-0" />Charges</span><span className="flex items-center gap-2"><i className="dash-dot dash-dot-1" />Payments</span></div>{trend.length ? <div className="h-44"><ResponsiveContainer><AreaChart data={trend} margin={{ top: 5, right: 4, left: -20, bottom: 0 }}><CartesianGrid vertical={false} stroke="var(--dash-line)" /><XAxis dataKey="month" tick={{ fill: "var(--dash-muted)", fontSize: 11 }} axisLine={false} tickLine={false} /><YAxis tick={{ fill: "var(--dash-muted)", fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={v => `${Math.round(v / 1000)}k`} /><Tooltip contentStyle={tooltipStyle} formatter={v => usd(v)} /><Area type="monotone" dataKey="charges" name="Charges" stroke={COLORS[0]} fill={COLORS[0]} fillOpacity={0.08} strokeWidth={2} /><Area type="monotone" dataKey="payments" name="Payments" stroke={COLORS[1]} fill={COLORS[1]} fillOpacity={0.04} strokeWidth={2} /></AreaChart></ResponsiveContainer></div> : <EmptyChart />}</Panel>}
    <Panel title="Practice health" subtitle="Scores from available audit evidence; each category is out of 10" className="dash-health"><div className="audit-health-score"><strong>{score.total ?? "—"}<small> / 100</small></strong><span className="audit-health-badge" data-band={score.band}>{score.grade}</span></div><div className="audit-score-track"><progress className="dash-progress dash-progress-0" value={score.total ?? 0} max={100} aria-label="Overall practice score" /><i title="Target: 85 or higher" /></div><p className="mb-4 text-xs text-ink-muted">Target 85+</p><ul className="audit-health-list">{score.categories.slice(0, 5).map((c, i) => <li key={c.key}><div><span title={c.evidence}>{c.label}</span><strong>{c.score ?? "—"} / 10</strong></div><progress className={`dash-progress dash-progress-${i % 5}`} value={c.score ?? 0} max={10} aria-label={c.label} /><small className="audit-health-status" data-band={c.score === null ? "no_data" : c.score >= 8.5 ? "on_target" : c.score >= 6 ? "watch" : "critical"}>{c.score === null ? "Data needed" : c.score >= 8.5 ? "Good" : c.score >= 6 ? "Fair" : "At risk"}</small></li>)}</ul></Panel>
    <Panel title="Revenue opportunity by area" subtitle="Estimates from the published report; categories may overlap" className="dash-opportunities" action={<Button variant="ghost" onClick={exportData} aria-label="Export revenue opportunities" title="Export CSV" className="!min-h-8 !px-2 !py-1"><Download className="h-4 w-4" /></Button>}>
      {buckets.length ? <OpportunityChart data={buckets} onOpen={() => nav(`/app/audits/${runId}/report`)} /> : <EmptyChart />}
      <LinkButton to={`/app/audits/${runId}/report`} variant="ghost" className="mt-auto">Review opportunities <ArrowUpRight size={14} /></LinkButton>
    </Panel>
    {dashboard && setup && <div className="audit-setup-slot">{setup}</div>}
    <Panel title="Payer denial rates" subtitle="Denied claim lines by payer" className="dash-payers"><ul className="space-y-4">{(p.denials?.by_payer ?? []).slice(0, 6).map((payer, i) => <li key={payer.payer} className="grid grid-cols-[minmax(80px,1fr)_minmax(80px,2fr)_50px] items-center gap-4 text-xs"><span className="truncate" title={payer.payer}>{payer.payer}</span><progress className={`dash-progress dash-progress-${i % 5}`} value={payer.denial_rate_lines_pct} max={100} aria-label={`${payer.payer} denial rate`} /><span className="text-right tabular">{payer.denial_rate_lines_pct.toFixed(1)}%</span></li>)}</ul>{!p.denials?.by_payer?.length && <EmptyChart />}</Panel>
    <Panel title="Top priorities" subtitle="From your audit findings" className="dash-priorities"><ul className="divide-y divide-line">{p.findings.filter(f => f.direction !== "info").slice(0, 3).map(f => <li key={f.id} className="flex items-start justify-between gap-3 py-3 text-xs"><span className="min-w-0"><strong className="block font-medium">{f.title}</strong><span className="mt-1 block capitalize text-ink-muted">{f.severity} priority</span></span>{f.dollar_impact > 0 && <span className="shrink-0 font-semibold">{usd(f.dollar_impact)}</span>}</li>)}</ul><LinkButton to={`/app/audits/${runId}/report`} variant="ghost" className="mt-3 !px-0">Full audit report <ArrowUpRight className="h-4 w-4" /></LinkButton></Panel>
  </div>;
}