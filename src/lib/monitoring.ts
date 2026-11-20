// Monthly monitoring: shared labels, targets and the Zoho task text (no AI, no PHI, no dollar amounts).
export type MonitoringMetric =
  "denial_rate" | "days_in_ar" | "net_collection_rate" | "underpayment_usd";
export type AlertDriver = {
  kind: "CARC" | "CPT" | "Payer";
  code: string;
  cnt?: number;
  prev_cnt?: number;
  cpts?: string | null;
  share?: number;
};
export type MonitoringAlert = {
  id: string;
  org_id: string;
  month: string;
  metric: MonitoringMetric;
  payer_id: string | null;
  payer_name: string | null;
  rule: "stddev" | "target" | "stddev+target";
  severity: "medium" | "high";
  prev_value: number | null;
  value: number | null;
  baseline_mean: number | null;
  baseline_sd: number | null;
  target: number | null;
  drivers: AlertDriver[];
  suggested_action: string;
  status: "open" | "acknowledged" | "resolved";
  zoho_status: string | null;
  created_at: string;
};

export const METRIC_LABEL: Record<MonitoringMetric | "practice_score", string> = {
  denial_rate: "Denial rate",
  days_in_ar: "Days in A/R",
  net_collection_rate: "Net collection rate",
  underpayment_usd: "Underpayments",
  practice_score: "Practice score",
};
/** Industry-default targets (chosen by the practice owner). */
export const TARGETS = {
  denial_rate: 5,
  days_in_ar: 35,
  net_collection_rate: 96,
  practice_score: 80,
} as const;
/** Count usable months per metric/payer; repeated metric rows cannot create history. */
export function enoughHistory(
  rows: { month: string; metric: string; payer_id: string | null; value: number | null }[],
) {
  const series = new Map<string, Set<string>>();
  for (const row of rows) {
    const key = `${row.metric}:${row.payer_id ?? "all"}`;
    const months = series.get(key) ?? new Set<string>();
    if (row.value !== null && Number.isFinite(Number(row.value))) months.add(row.month.slice(0, 7));
    series.set(key, months);
  }
  return series.size > 0 && [...series.values()].every((months) => months.size >= 6);
}

const unit = (m: MonitoringMetric) =>
  m === "days_in_ar" ? " days" : m === "underpayment_usd" ? "" : "%";
const fmt = (m: MonitoringMetric, v: number | null) =>
  v == null
    ? "—"
    : m === "underpayment_usd"
      ? `$${Math.round(v).toLocaleString("en-US")}`
      : `${Number(v).toFixed(1)}${unit(m)}`;

export function alertTitle(a: Pick<MonitoringAlert, "metric" | "payer_name">) {
  return `${METRIC_LABEL[a.metric]}${a.payer_name ? ` · ${a.payer_name}` : a.metric === "denial_rate" ? " · all payers" : ""}`;
}

/** In-app change line (dollar figures allowed in the signed-in portal only). */
export function alertChange(a: MonitoringAlert) {
  const parts = [`${fmt(a.metric, a.prev_value)} → ${fmt(a.metric, a.value)}`];
  if (a.prev_value != null && a.value != null && a.metric !== "underpayment_usd") {
    const d = Number(a.value) - Number(a.prev_value);
    parts.push(
      `(${d >= 0 ? "+" : ""}${d.toFixed(1)}${a.metric === "days_in_ar" ? " days" : " points"})`,
    );
  }
  if (a.baseline_mean != null) parts.push(`· 6-month average ${fmt(a.metric, a.baseline_mean)}`);
  return parts.join(" ");
}

export function driverText(d: AlertDriver) {
  if (d.kind === "CARC")
    return `CARC ${d.code}: ${d.cnt ?? 0} denials (prior month ${d.prev_cnt ?? 0})${d.cpts ? ` on CPT ${d.cpts}` : ""}`;
  if (d.kind === "CPT") return `CPT ${d.code}: ${d.cnt ?? 0} underpaid lines`;
  return `${d.code}: ${d.share ?? 0}% of A/R`;
}

export function ruleText(r: MonitoringAlert["rule"]) {
  return r === "stddev+target"
    ? "More than 2 standard deviations from the 6-month average, and crossed its target"
    : r === "stddev"
      ? "More than 2 standard deviations from the 6-month average"
      : "Crossed its target";
}

/** Zoho CRM task for a high alert. Business facts only: no patient data, claims or dollar amounts. */
export function zohoTaskFor(
  a: MonitoringAlert,
  org: { name: string; crm_lead_id: string | null },
  baseUrl: string,
  today = new Date(),
) {
  let change: string;
  if (a.metric === "underpayment_usd") {
    const pctUp =
      a.baseline_mean && a.value != null && Number(a.baseline_mean) > 0
        ? Math.round((Number(a.value) / Number(a.baseline_mean) - 1) * 100)
        : null;
    change =
      pctUp != null
        ? `Underpayments are ${pctUp}% above their 6-month average`
        : "Underpayments rose well above their 6-month average";
  } else {
    const d =
      a.prev_value != null && a.value != null ? Number(a.value) - Number(a.prev_value) : null;
    change = `${fmt(a.metric, a.prev_value)} → ${fmt(a.metric, a.value)}${d != null ? ` (${d >= 0 ? "+" : ""}${d.toFixed(1)}${a.metric === "days_in_ar" ? " days" : " points"})` : ""}`;
  }
  const drivers = a.drivers
    .slice(0, 3)
    .map((d) =>
      d.kind === "Payer"
        ? `${d.code} (${d.share ?? 0}% of A/R)`
        : `${d.kind} ${d.code}${d.cnt != null ? ` ×${d.cnt}` : ""}`,
    )
    .join(", ");
  const due = new Date(today.getTime() + 2 * 86400000).toISOString().slice(0, 10);
  const task: Record<string, unknown> = {
    Subject: `High monitoring alert: ${alertTitle(a)} — ${org.name}`.slice(0, 250),
    Due_Date: due,
    Priority: "High",
    Status: "Not Started",
    Description: [
      `Practice: ${org.name}`,
      `Month: ${a.month.slice(0, 7)}`,
      `Metric: ${alertTitle(a)}`,
      `Change: ${change}`,
      `Rule: ${ruleText(a.rule)}`,
      drivers ? `Likely driver: ${drivers}` : null,
      `Suggested action: ${a.suggested_action}`,
      `Open in REVCONTROL: ${baseUrl}/admin/orgs/${a.org_id}`,
    ]
      .filter(Boolean)
      .join("\n"),
  };
  if (org.crm_lead_id) {
    task["What_Id"] = { id: org.crm_lead_id };
    task["$se_module"] = "Leads";
  }
  return task;
}
