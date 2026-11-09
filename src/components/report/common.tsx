import type { ReactNode } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
  LineChart,
  Line,
} from "recharts";
import { Alert } from "@/components/ui";
import { usd } from "@/lib/format";

export function Section({
  title,
  children,
  subtitle,
}: {
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="mb-8">
      <h2 className="print-keep text-lg">{title}</h2>
      {subtitle && <p className="mb-3 text-sm text-slate-500">{subtitle}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

/** Engines without enough data say so instead of showing a zero (PRD 18.2). */
export function NotEnoughData({ message }: { message?: string | null }) {
  return (
    <Alert kind="info" title="Not enough data to assess">
      {message ?? "Upload the related report to include this check."}
    </Alert>
  );
}

const BRAND = "var(--ui-action)",
  GREY = "var(--control-muted)",
  AMBER = "var(--control-orange-ink)";
const tooltipStyle = {
  background: "var(--control-card)",
  color: "var(--control-ink)",
  border: "1px solid var(--control-line)",
  borderRadius: 8,
};

export function Bars({
  data,
  x,
  bars,
  height = 260,
  money,
}: {
  data: Record<string, unknown>[];
  x: string;
  bars: { key: string; label: string; color?: string }[];
  height?: number;
  money?: boolean;
}) {
  return (
    <div className="report-section" style={{ width: "100%", height }}>
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 8, right: 8, left: 8, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--control-line)" />
          <XAxis dataKey={x} tick={{ fontSize: 12, fill: GREY }} />
          <YAxis
            tick={{ fontSize: 12, fill: GREY }}
            tickFormatter={(v) => (money ? usd(v) : String(v))}
            width={money ? 70 : 40}
          />
          <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => (money ? usd(v) : v)} />
          {bars.length > 1 && <Legend />}
          {bars.map((b, i) => (
            <Bar
              key={b.key}
              dataKey={b.key}
              name={b.label}
              fill={b.color ?? [BRAND, GREY, AMBER][i % 3]}
              radius={[3, 3, 0, 0]}
              isAnimationActive={false}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function Lines({
  data,
  x,
  lines,
  height = 260,
}: {
  data: Record<string, unknown>[];
  x: string;
  lines: { key: string; label: string }[];
  height?: number;
}) {
  return (
    <div className="report-section" style={{ width: "100%", height }}>
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 8, right: 8, left: 8, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--control-line)" />
          <XAxis dataKey={x} tick={{ fontSize: 12, fill: GREY }} />
          <YAxis tick={{ fontSize: 12, fill: GREY }} tickFormatter={(v) => usd(v)} width={70} />
          <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => usd(v)} />
          <Legend />
          {lines.map((l, i) => (
            <Line
              key={l.key}
              dataKey={l.key}
              name={l.label}
              stroke={[BRAND, GREY][i % 2]}
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
