import type { ReactNode } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowUpRight, Download } from "lucide-react";
import { Button, LinkButton } from "@/components/ui";
import { BUCKET_LABEL, usd } from "@/lib/format";
import { practiceScore } from "@/lib/insights";
import { documentationGapLabel, isDocumentationGap } from "@/lib/documentation-report";
import { reportWording } from "@/lib/report-wording";
import type { ReportPayload } from "@/types";

const COLORS = [
  "var(--dash-chart-a)",
  "var(--dash-chart-b)",
  "var(--dash-chart-c)",
  "var(--dash-chart-d)",
  "var(--dash-chart-e)",
];
const tooltipStyle = {
  background: "var(--dash-surface)",
  border: "1px solid var(--dash-line)",
  borderRadius: 8,
  color: "var(--dash-ink)",
};
function Panel({
  title,
  subtitle,
  action,
  children,
  className = "",
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`dash-panel ${className}`}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm">{title}</h2>
          {subtitle && <p className="mt-1 text-xs text-ink-muted">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
function EmptyChart() {
  return (
    <div className="flex h-40 items-center justify-center text-sm text-ink-muted">
      No data in this report
    </div>
  );
}
function Donut({
  data,
  center,
  label,
}: {
  data: { name: string; value: number }[];
  center: string;
  label: string;
}) {
  if (!data.some((d) => d.value > 0)) return <EmptyChart />;
  return (
    <div className="flex min-h-40 items-center gap-3">
      <ul className="min-w-0 flex-1 space-y-3">
        {data.map((d, i) => (
          <li key={d.name} className="flex items-center gap-2 text-xs">
            <span className={`dash-dot dash-dot-${i % 5}`} />
            <span className="min-w-0 flex-1">{d.name}</span>
            <span className="tabular font-medium">{d.value.toLocaleString()}</span>
          </li>
        ))}
      </ul>
      <div className="relative h-40 w-40 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              innerRadius={54}
              outerRadius={69}
              paddingAngle={3}
              stroke="none"
            >
              {data.map((d, i) => (
                <Cell key={d.name} fill={COLORS[i % COLORS.length]} />
              ))}
            </Pie>
            <Tooltip contentStyle={tooltipStyle} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <strong className="text-xl">{center}</strong>
          <span className="text-[11px] text-ink-muted">{label}</span>
        </div>
      </div>
    </div>
  );
}
export function AuditOverview({
  p,
  runId,
  omitCollections = false,
}: {
  p: ReportPayload;
  runId: string;
  omitCollections?: boolean;
}) {
  const score = practiceScore(p);
  const severity = ["Critical", "High", "Medium", "Low"].map((name) => ({
    name,
    value: p.findings.filter((f) => f.severity === name.toLowerCase()).length,
  }));
  const ar = (p.revenue_cycle?.ar_buckets ?? []).map((b) => ({ name: b.bucket, value: b.balance }));
  const buckets = Object.entries(p.headline.buckets)
    .filter(([, value]) => value > 0)
    .map(([key, value]) => ({ name: BUCKET_LABEL[key] ?? key.replaceAll("_", " "), value }));
  const trend = p.revenue_cycle?.collections_trend ?? [];
  const exportData = () => {
    const csv = [
      "Revenue opportunity,USD",
      ...buckets.map((b) => `"${b.name.replaceAll('"', '""')}",${b.value}`),
    ].join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "audit-opportunities.csv";
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <div className="dash-chart-grid">
      <Panel title="Finding severity" subtitle="Latest published audit" className="dash-severity">
        <Donut data={severity} center={String(p.findings.length)} label="findings" />
      </Panel>
      <Panel title="A/R aging" subtitle="Outstanding balances" className="dash-aging">
        <Donut data={ar} center={usd(p.revenue_cycle?.total_ar)} label="total A/R" />
      </Panel>
      {!omitCollections && (
        <Panel
          title="Collections trend"
          subtitle="Charges and payments by month"
          className="dash-trend"
        >
          <div className="mb-3 flex gap-4 text-xs text-ink-muted">
            <span className="flex items-center gap-2">
              <i className="dash-dot dash-dot-0" />
              Charges
            </span>
            <span className="flex items-center gap-2">
              <i className="dash-dot dash-dot-1" />
              Payments
            </span>
          </div>
          {trend.length ? (
            <div className="h-44">
              <ResponsiveContainer>
                <AreaChart data={trend} margin={{ top: 5, right: 4, left: -20, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="var(--dash-line)" />
                  <XAxis
                    dataKey="month"
                    tick={{ fill: "var(--dash-muted)", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: "var(--dash-muted)", fontSize: 10 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `${Math.round(v / 1000)}k`}
                  />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v) => usd(v)} />
                  <Area
                    type="monotone"
                    dataKey="charges"
                    name="Charges"
                    stroke={COLORS[0]}
                    fill={COLORS[0]}
                    fillOpacity={0.08}
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="payments"
                    name="Payments"
                    stroke={COLORS[1]}
                    fill={COLORS[1]}
                    fillOpacity={0.04}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyChart />
          )}
        </Panel>
      )}
      <Panel
        title="Revenue opportunity by area"
        subtitle="Estimates from the published report; categories may overlap"
        className="dash-opportunities"
        action={
          <Button
            variant="ghost"
            onClick={exportData}
            aria-label="Export revenue opportunities"
            title="Export CSV"
            className="!min-h-8 !px-2 !py-1"
          >
            <Download className="h-4 w-4" />
          </Button>
        }
      >
        {buckets.length ? (
          <div className="h-56">
            <ResponsiveContainer>
              <BarChart data={buckets} margin={{ left: -15, right: 5, bottom: 20 }}>
                <CartesianGrid vertical={false} stroke="var(--dash-line)" />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 10, fill: "var(--dash-muted)" }}
                  interval={0}
                  tickFormatter={(v) => (v.length > 16 ? `${v.slice(0, 14)}…` : v)}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 10, fill: "var(--dash-muted)" }}
                  tickFormatter={(v) => `$${v / 1000}k`}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip contentStyle={tooltipStyle} formatter={(v) => usd(v)} />
                <Bar dataKey="value" name="Opportunity" radius={[4, 4, 0, 0]} maxBarSize={38}>
                  {buckets.map((b, i) => (
                    <Cell key={b.name} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <EmptyChart />
        )}
      </Panel>
      <Panel title="Practice health" subtitle={score.grade} className="dash-health">
        <div className="mb-4 flex items-baseline gap-2">
          <strong className="font-serif text-3xl">{score.total ?? "—"}</strong>
          <span className="text-xs text-ink-muted">/ 100 · target 85+</span>
        </div>
        <ul className="space-y-3">
          {score.categories.slice(0, 5).map((c, i) => (
            <li key={c.key} className="grid grid-cols-[1fr_80px_24px] items-center gap-2 text-xs">
              <span>{c.label}</span>
              <progress
                className={`dash-progress dash-progress-${i % 5}`}
                value={c.score ?? 0}
                max={10}
                aria-label={c.label}
              />
              <span className="text-right">{c.score ?? "—"}</span>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel
        title="Payer denial rates"
        subtitle="Denied claim lines by payer"
        className="dash-payers"
      >
        <ul className="space-y-4">
          {(p.denials?.by_payer ?? []).slice(0, 6).map((payer, i) => (
            <li
              key={payer.payer}
              className="grid grid-cols-[minmax(80px,1fr)_minmax(80px,2fr)_50px] items-center gap-4 text-xs"
            >
              <span className="truncate" title={reportWording(payer.payer)}>
                {reportWording(payer.payer)}
              </span>
              <progress
                className={`dash-progress dash-progress-${i % 5}`}
                value={payer.denial_rate_lines_pct}
                max={100}
                aria-label={`${reportWording(payer.payer)} denial rate`}
              />
              <span className="text-right tabular">{payer.denial_rate_lines_pct.toFixed(1)}%</span>
            </li>
          ))}
        </ul>
        {!p.denials?.by_payer?.length && <EmptyChart />}
      </Panel>
      <Panel title="Top priorities" subtitle="From your audit findings" className="dash-priorities">
        <ul className="divide-y divide-line">
          {p.findings
            .filter((f) => f.direction !== "info")
            .slice(0, 3)
            .map((f) => (
              <li key={f.id} className="flex items-start justify-between gap-3 py-3 text-xs">
                <span className="min-w-0">
                  <strong className="block font-medium">{reportWording(f.title)}</strong>
                  {isDocumentationGap(f) ? (
                    <span className="mt-1 block text-ink-muted">{documentationGapLabel(f.dollar_impact)}</span>
                  ) : (
                    <span className="mt-1 block capitalize text-ink-muted">{f.severity} priority</span>
                  )}
                </span>
                {f.dollar_impact > 0 && (
                  <span className="shrink-0 font-semibold">{usd(f.dollar_impact)}</span>
                )}
              </li>
            ))}
        </ul>
        <LinkButton to={`/app/audits/${runId}/report`} variant="ghost" className="mt-3 !px-0">
          Full audit report <ArrowUpRight className="h-4 w-4" />
        </LinkButton>
      </Panel>
    </div>
  );
}
