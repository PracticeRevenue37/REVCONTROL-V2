// Monthly monitoring job: SQL tick (runs, metrics, staff-visible alerts) -> enqueue runs.
// The summary email (SQL trigger) and Zoho tasks for high alerts (publishMonitoringFollowUps) happen only when the month's report is published.
import type { SupabaseClient } from "@supabase/supabase-js";
import { isProductionEnv, serverAppEnv } from "@/lib/app-env";
import { zohoTaskFor, type MonitoringAlert } from "@/lib/monitoring";
import { ZOHO_GATEWAY, zohoConfigured, zohoHeaders } from "./_shared/zoho.server";

type TaskResult = {
  alert_id: string;
  status:
    "sent" | "dry_run" | "skipped_test" | "skipped_nonproduction" | "not_configured" | "failed";
  task?: Record<string, unknown>;
  code?: string;
};

/** Create Zoho tasks for high alerts. Test practices are never sent. dryRun returns the payload without calling Zoho. */
export async function zohoTasksForAlerts(
  db: SupabaseClient,
  alertIds: string[],
  opts: { dryRun?: boolean } = {},
): Promise<TaskResult[]> {
  if (!alertIds.length) return [];
  const { data: alerts } = await db
    .from("monitoring_alerts")
    .select("*")
    .in("id", alertIds)
    .eq("severity", "high");
  const out: TaskResult[] = [];
  const baseUrl = process.env["APP_BASE_URL"] || "";
  for (const a of (alerts ?? []) as MonitoringAlert[]) {
    const { data: org } = await db
      .from("organizations")
      .select("name,crm_lead_id,is_test")
      .eq("id", a.org_id)
      .single();
    if (!org) continue;
    const task = zohoTaskFor(a, org, baseUrl);
    let r: TaskResult;
    if (opts.dryRun) r = { alert_id: a.id, status: "dry_run", task };
    else if (org.is_test) r = { alert_id: a.id, status: "skipped_test" };
    else if (!isProductionEnv(serverAppEnv()))
      r = { alert_id: a.id, status: "skipped_nonproduction" };
    else if (!zohoConfigured()) r = { alert_id: a.id, status: "not_configured" };
    else {
      const res = await fetch(`${ZOHO_GATEWAY}/Tasks`, {
        method: "POST",
        headers: zohoHeaders(),
        body: JSON.stringify({ data: [task] }),
      }).catch(() => null);
      const body = res ? await res.json().catch(() => ({})) : {};
      const ok =
        !!res?.ok && (body as { data?: { status?: string }[] })?.data?.[0]?.status === "success";
      r = {
        alert_id: a.id,
        status: ok ? "sent" : "failed",
        code: res ? String(res.status) : "network",
      };
    }
    if (!opts.dryRun)
      await db.from("monitoring_alerts").update({ zoho_status: r.status }).eq("id", a.id);
    out.push(r);
  }
  return out;
}

export async function runMonthlyMonitoring(db: SupabaseClient, today?: string) {
  const tick = await db.rpc("monitoring_monthly_tick", today ? { p_today: today } : {});
  if (tick.error) throw new Error("MONITORING_TICK_FAILED");
  const outcomes = (tick.data ?? []) as {
    org_id: string;
    run_id?: string;
    month: string;
    alerts?: number;
    no_data?: boolean;
    reason?: string;
  }[];
  const created = outcomes.filter(
    (c): c is typeof c & { run_id: string } => typeof c.run_id === "string" && !c.no_data,
  );
  const { runAudit } = await import("./run-audit.server");
  for (const c of created) {
    try {
      await runAudit(db, c.run_id);
    } catch {
      console.error("MONITORING_ENQUEUE_FAILED");
    }
  }
  return {
    runs: created.length,
    alerts: created.reduce((n, c) => n + (c.alerts ?? 0), 0),
    ...(outcomes.some((c) => c.no_data)
      ? {
          skipped: outcomes
            .filter((c) => c.no_data)
            .map((c) => ({ org_id: c.org_id, month: c.month, reason: "No new data" })),
        }
      : {}),
  };
}

/** Called right after a report is published: Zoho tasks for that monitoring month's untasked high alerts. */
export async function publishMonitoringFollowUps(db: SupabaseClient, runId: string) {
  const { data: run } = await db
    .from("audit_runs")
    .select("org_id,monitoring_month")
    .eq("id", runId)
    .single();
  if (!run?.monitoring_month) return [];
  const { data: high } = await db
    .from("monitoring_alerts")
    .select("id")
    .eq("org_id", run.org_id)
    .eq("month", run.monitoring_month)
    .eq("severity", "high")
    .is("zoho_status", null);
  return zohoTasksForAlerts(
    db,
    (high ?? []).map((h) => h.id),
  );
}
