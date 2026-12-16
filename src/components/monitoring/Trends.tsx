import type { ReactNode } from "react";
import { useMemo } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { supabase } from "@/lib/supabase";
import { errorText, reportCallError, rpc } from "@/lib/api";
import { useAsync } from "@/lib/hooks";
import { practiceScore } from "@/lib/insights";
import { usd } from "@/lib/format";
import { Alert, Badge, Button, Card, LinkButton, Loadable } from "@/components/ui";
import {
  alertChange,
  alertTitle,
  driverText,
  enoughHistory,
  ruleText,
  TARGETS,
  type MonitoringAlert,
} from "@/lib/monitoring";
import type { ReportPayload } from "@/types";
import { toast } from "sonner";

function readError(endpoint: string, error: { code?: string }, label: string): Error {
  const code = /^[A-Z0-9_]{1,30}$/.test(error.code ?? "") ? error.code : "READ_FAILED";
  reportCallError("rpc", endpoint, code ?? "READ_FAILED");
  return Object.assign(
    new Error(
      `${label} could not load right now. Please try again; if this continues, contact info@revcontrolai.com.`,
    ),
    { code, endpoint },
  );
}

type MetricRow = {
  month: string;
  metric: string;
  payer_id: string | null;
  source?: string | null;
  value: number | null;
  volume: number;
  payers: { name: string; standard_name: string | null } | null;
};
const COLORS = [
  "var(--workspace-ink, #111)",
  "var(--workspace-accent, #f26b1d)",
  "#2f6f8f",
  "#7a5c99",
  "#5b6676",
  "#a0522d",
];
const mLabel = (m: string) =>
  new Date(m + "T00:00:00Z").toLocaleDateString("en-US", {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  });

function useTrendData(orgId: string) {
  return useAsync(async () => {
    const since = new Date();
    since.setUTCDate(1);
    since.setUTCMonth(since.getUTCMonth() - 13);
    const [m, runs] = await Promise.all([
      supabase
        .from("monthly_metrics")
        .select("month,metric,payer_id,value,volume,source,payers(name,standard_name)")
        .eq("org_id", orgId)
        .gte("month", since.toISOString().slice(0, 10))
        .order("month"),
      supabase
        .from("audit_runs")
        .select("id,monitoring_month")
        .eq("org_id", orgId)
        .not("monitoring_month", "is", null),
    ]);
    if (m.error) throw readError("monthly_metrics", m.error, "Trends");
    if (runs.error) throw readError("audit_runs", runs.error, "Trends");
    const runIds = (runs.data ?? []).map((r) => r.id);
    const scores: Record<string, number | null> = {};
    const under: Record<string, number | null> = {};
    if (runIds.length) {
      const { data: reps, error: reportError } = await supabase
        .from("reports")
        .select("run_id,payload,version")
        .in("run_id", runIds)
        .not("published_at", "is", null)
        .is("unpublished_at", null)
        .order("version");
      if (reportError) throw readError("reports", reportError, "Trends");
      for (const r of reps ?? []) {
        const month = (runs.data ?? []).find((x) => x.id === r.run_id)?.monitoring_month;
        if (!month) continue;
        const payload = r.payload as ReportPayload;
        scores[month] = practiceScore(payload).total;
        // Same figure the report shows: the audit run's underpayment total for the period
        const u = (payload as { underpayments?: { period_usd?: number | string | null } })
          .underpayments?.period_usd;
        under[month] = u == null ? null : Number(u);
      }
    }
    return { rows: (m.data ?? []) as unknown as MetricRow[], scores, under };
  }, [orgId]);
}

function Chart({
  title,
  subtitle,
  data,
  lines,
  target,
  fmt,
}: {
  title: string;
  subtitle?: string;
  data: Record<string, unknown>[];
  lines: { key: string; name: string }[];
  target?: number;
  fmt: (v: number) => string;
}) {
  return (
    <Card title={title} subtitle={subtitle}>
      {data.some(row => lines.some(line => row[line.key] != null && Number.isFinite(Number(row[line.key])))) ? (
        <div
          className="h-64"
          role="img"
          aria-label={`${title} by month${target != null ? `, target ${fmt(target)}` : ""}`}
        >
          <ResponsiveContainer>
            <LineChart data={data} margin={{ left: -6, right: 12, top: 8 }}>
              <CartesianGrid
                vertical={false}
                strokeDasharray="3 3"
                stroke="var(--workspace-line, #ddd)"
              />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis
                tick={{ fontSize: 11 }}
                tickFormatter={fmt}
                domain={[0, (max: number) => Math.max(max, target ?? max)]}
                axisLine={false}
                tickLine={false}
                width={64}
              />
              <Tooltip formatter={(v) => fmt(Number(v))} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              {target != null && (
                <ReferenceLine
                  y={target}
                  ifOverflow="extendDomain"
                  stroke="hsl(var(--success, 158 64% 32%))"
                  strokeDasharray="6 4"
                  label={{
                    value: `Target ${fmt(target)}`,
                    fontSize: 11,
                    position: "insideTopRight",
                  }}
                />
              )}
              {lines.map((l, i) => (
                <Line
                  key={l.key}
                  dataKey={l.key}
                  name={l.name}
                  stroke={COLORS[i % COLORS.length]}
                  strokeWidth={i === 0 ? 2.5 : 1.75}
                  dot={{ r: 3 }}
                  connectNulls
                  isAnimationActive={false}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <p className="py-10 text-center text-sm text-muted-foreground">Not enough history yet. This chart will fill in as published monthly results become available.</p>
      )}
    </Card>
  );
}

export function TrendsCharts({ orgId }: { orgId: string }) {
  const state = useTrendData(orgId);
  const charts = useMemo(() => {
    if (!state.data) return null;
    const { rows, scores, under } = state.data;
    const months = [...new Set([...rows.map((r) => r.month), ...Object.keys(scores)])]
      .sort()
      .slice(-12);
    const base = months.map((m) => ({ month: m, label: mLabel(m) }) as Record<string, unknown>);
    const series = (metric: string) =>
      base.map((b) => ({
        ...b,
        v:
          rows.find((r) => r.month === b.month && r.metric === metric && !r.payer_id)?.value ??
          null,
      }));
    // denial rate: all payers + top 5 payers by volume
    const vol = new Map<string, { name: string; n: number }>();
    rows
      .filter((r) => r.metric === "denial_rate" && r.payer_id)
      .forEach((r) => {
        if (!r.payer_id) return;
        const cur = vol.get(r.payer_id) ?? {
          name: r.payers?.standard_name || r.payers?.name || "Unknown payer",
          n: 0,
        };
        cur.n += r.volume;
        vol.set(r.payer_id, cur);
      });
    const top = [...vol.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 5);
    const denial = base.map((b) => {
      const o: Record<string, unknown> = {
        ...b,
        all:
          rows.find((r) => r.month === b.month && r.metric === "denial_rate" && !r.payer_id)
            ?.value ?? null,
      };
      top.forEach(([id]) => {
        o[id] =
          rows.find((r) => r.month === b.month && r.metric === "denial_rate" && r.payer_id === id)
            ?.value ?? null;
      });
      return o;
    });
    return {
      months,
      denial,
      top,
      ar: series("days_in_ar"),
      ncr: series("net_collection_rate"),
      under: base.map((b) => ({ ...b, v: under[b.month as string] ?? null })),
      score: base.map((b) => ({ ...b, v: scores[b.month as string] ?? null })),
    };
  }, [state.data]);
  const pctF = (v: number) => `${Number(v).toFixed(0)}%`;
  return (
    <Loadable state={state}>
      {() =>
        charts && (
          <div className="grid gap-4 lg:grid-cols-2">
            {state.data?.rows.some((r) => r.source === "audit_backfill") && (
              <p className="lg:col-span-2 text-sm text-muted-foreground">
                Earlier months come from your published audit. Monthly monitoring replaces each month as it is measured.
              </p>
            )}
            {!enoughHistory(state.data?.rows ?? []) && <div className="lg:col-span-2" role="status"><Alert>Not enough history yet for a six-month baseline. Available published months are shown below with target lines.</Alert></div>}
            <div className="lg:col-span-2">
              <Chart
                title="Denial rate by payer"
                subtitle={`Share of claim lines denied, by month of service · ${charts.months.length} month${charts.months.length === 1 ? "" : "s"}`}
                data={charts.denial}
                lines={[
                  { key: "all", name: "All payers" },
                  ...charts.top.map(([id, p]) => ({ key: id, name: p.name })),
                ]}
                target={TARGETS.denial_rate}
                fmt={pctF}
              />
            </div>
            <Chart
              title="Days in A/R"
              subtitle="Lower is better"
              data={charts.ar}
              lines={[{ key: "v", name: "Days in A/R" }]}
              target={TARGETS.days_in_ar}
              fmt={(v) => `${Math.round(v)}`}
            />
            <Chart
              title="Net collection rate"
              subtitle="Paid ÷ allowed · higher is better"
              data={charts.ncr}
              lines={[{ key: "v", name: "Net collection rate" }]}
              target={TARGETS.net_collection_rate}
              fmt={pctF}
            />
            <Chart
              title="Underpayments"
              subtitle="From each published monthly report · months without one show no value"
              data={charts.under}
              lines={[{ key: "v", name: "Underpayments" }]}
              fmt={(v) => usd(v)}
            />
            <Chart
              title="Practice score"
              subtitle="From each published monthly report · out of 100"
              data={charts.score}
              lines={[{ key: "v", name: "Practice score" }]}
              target={TARGETS.practice_score}
              fmt={(v) => `${Math.round(v)}`}
            />
          </div>
        )
      }
    </Loadable>
  );
}

const SEV_TONE = { high: "red", medium: "amber" } as const;
const STATUS_LABEL = { open: "Open", acknowledged: "Acknowledged", resolved: "Resolved" } as const;

export function AlertCentre({ orgId, compact = false }: { orgId: string; compact?: boolean }) {
  const history = useAsync(async () => {
    const since = new Date();
    since.setUTCMonth(since.getUTCMonth() - 6);
    const { data, error } = await supabase
      .from("monthly_metrics")
      .select("month,metric,payer_id,value")
      .eq("org_id", orgId)
      .gte("month", since.toISOString().slice(0, 7) + "-01");
    if (error) throw readError("monthly_metrics", error, "Monthly history");
    return enoughHistory(data ?? []);
  }, [orgId]);
  const state = useAsync(async () => {
    const { data, error } = await supabase
      .from("monitoring_alerts")
      .select("*")
      .eq("org_id", orgId)
      .order("month", { ascending: false })
      .order("severity")
      .limit(compact ? 5 : 100);
    if (error) throw readError("monitoring_alerts", error, "Alerts");
    return (data ?? []) as unknown as MonitoringAlert[];
  }, [orgId, compact]);
  const noData = useAsync(
    async () => {
      const { data, error } = await supabase
          .from("monitoring_no_data")
          .select("month")
          .eq("org_id", orgId)
          .order("month", { ascending: false })
          .limit(1)
          .maybeSingle();
      if (error) throw readError("monitoring_no_data", error, "Monthly delivery status");
      return data?.month ?? null;
    },
    [orgId],
  );
  const noDataMonth = noData.data
    ? new Date(noData.data + "T00:00:00Z").toLocaleDateString("en-US", {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      })
    : null;
  const set = async (id: string, status: MonitoringAlert["status"]) => {
    try {
      await rpc("monitoring_set_alert_status", { p_alert: id, p_status: status });
      toast.success(`Marked ${STATUS_LABEL[status].toLowerCase()}.`);
      state.reload(true);
    } catch (e) {
      toast.error(errorText(e));
    }
  };
  return (
    <Card
      title="Alert centre"
      subtitle="Rule-based checks each month: a move of more than 2 standard deviations from the 6-month average, or crossing a target."
    >
      {noData.error && <Alert kind="error">{noData.error}</Alert>}
      {noDataMonth && (
        <div className="mb-3">
          <Alert kind="warning" title={`No new data for ${noDataMonth}`}>
            Upload this month's files so the monthly audit can run.
          </Alert>
        </div>
      )}
      <Loadable state={state}>
        {(alerts) =>
          alerts.length === 0 ? (
            <div className="space-y-3 py-4" role="status">
              <Badge>
                {history.error
                  ? "History unavailable"
                  : history.loading
                    ? "Checking history…"
                    : history.data
                      ? "No alerts recorded"
                      : "Waiting for monthly history"}
              </Badge>
              <p className="text-sm text-muted-foreground">
                {history.error
                  ? history.error
                  : history.loading
                    ? "Checking the available monthly results."
                    : history.data
                      ? "No alerts are recorded in the available history. Review Trends for the latest monthly results."
                      : "There isn't enough monthly history for a six-month baseline yet. This does not mean there are no issues in your audit. Target-based alerts can appear before the baseline is ready."}
              </p>
              {!compact && (
                <div className="flex flex-wrap gap-2">
                  <LinkButton to="/app/trends" variant="secondary">
                    View trends
                  </LinkButton>
                  <Button
                    variant="ghost"
                    onClick={() => {
                      history.reload(true);
                      state.reload(true);
                      noData.reload(true);
                    }}
                  >
                    Check again
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <ul className="space-y-3">
              {alerts.map((a) => (
                <li
                  key={a.id}
                  className="rounded-xl border p-4"
                  style={{ borderColor: "var(--workspace-line, #ddd)" }}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={SEV_TONE[a.severity]}>
                      {a.severity === "high" ? "High" : "Medium"}
                    </Badge>
                    <strong>{alertTitle(a)}</strong>
                    <span className="text-sm text-muted-foreground">{mLabel(a.month)}</span>
                    <Badge>{STATUS_LABEL[a.status]}</Badge>
                  </div>
                  <p className="mt-2 text-sm">
                    <span className="font-medium">Change:</span> {alertChange(a)}
                  </p>
                  <p className="text-sm text-muted-foreground">{ruleText(a.rule)}</p>
                  {a.drivers.length > 0 && (
                    <div className="mt-2 text-sm">
                      <span className="font-medium">Likely driver:</span>
                      <ul className="ml-5 list-disc">
                        {a.drivers.map((d, i) => (
                          <li key={i}>{driverText(d)}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <p className="mt-2 text-sm">
                    <span className="font-medium">Suggested action:</span> {a.suggested_action}
                  </p>
                  {!compact && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {a.status !== "acknowledged" && a.status !== "resolved" && (
                        <Button variant="secondary" onClick={() => set(a.id, "acknowledged")}>
                          Acknowledge
                        </Button>
                      )}
                      {a.status !== "resolved" && (
                        <Button variant="secondary" onClick={() => set(a.id, "resolved")}>
                          Mark resolved
                        </Button>
                      )}
                      {a.status !== "open" && (
                        <Button variant="ghost" onClick={() => set(a.id, "open")}>
                          Reopen
                        </Button>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )
        }
      </Loadable>
    </Card>
  );
}

export function PlanNotice({ orgId }: { orgId: string }) {
  const state = useAsync(
    async () => {
      const { data, error } = await supabase.from("organizations").select("plan").eq("id", orgId).maybeSingle();
      if (error) throw readError("organizations", error, "Monitoring access");
      if (!data) throw readError("organizations", { code: "PRACTICE_UNAVAILABLE" }, "Monitoring access");
      return data.plan;
    },
    [orgId],
  );
  if (state.error) return <Alert kind="error">{state.error}</Alert>;
  if (state.data !== "free") return null;
  return (
    <Alert>
      Monthly monitoring is not on for this practice yet. Trends fill in automatically once your
      practice moves to the monitoring plan; ask your REVCONTROL contact.
    </Alert>
  );
}

/** Shows Trends/Alerts only for practices on the monitoring plan; otherwise a short explanation. */
export function MonitoringGate({
  orgId,
  what,
  children,
}: {
  orgId: string;
  what: "Trends" | "Alerts";
  children: ReactNode;
}) {
  const state = useAsync(
    async () => {
      const { data, error } = await supabase.from("organizations").select("plan").eq("id", orgId).maybeSingle();
      if (error) throw readError("organizations", error, "Monitoring access");
      if (!data) throw readError("organizations", { code: "PRACTICE_UNAVAILABLE" }, "Monitoring access");
      return data.plan;
    },
    [orgId],
  );
  if (state.error) return <Alert kind="error">{state.error}</Alert>;
  if (state.loading) return null;
  if (!["monitoring", "complete"].includes(state.data ?? ""))
    return (
      <Alert>
        {what} come with monthly monitoring, which is not on for this practice. With monitoring,
        REVCONTROL runs an audit each month and shows{" "}
        {what === "Trends"
          ? "12-month trends with target lines"
          : "alerts when a figure moves outside its normal range"}
        . Ask your REVCONTROL contact to turn it on.
      </Alert>
    );
  return <>{children}</>;
}
