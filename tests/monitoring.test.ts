import { describe, expect, it, vi } from "vitest";
import { TARGETS, zohoTaskFor, type MonitoringAlert } from "@/lib/monitoring";

const alert = (o: Partial<MonitoringAlert>): MonitoringAlert => ({
  id: "a",
  org_id: "o",
  month: "2026-09-01",
  metric: "denial_rate",
  payer_id: "p",
  payer_name: "SYNTH Spike Health",
  rule: "target",
  severity: "high",
  prev_value: 2.5,
  value: 17.5,
  baseline_mean: 2.5,
  baseline_sd: null,
  target: 5,
  drivers: [{ kind: "CARC", code: "197", cnt: 5, prev_cnt: 0 }],
  suggested_action: "Check prior auth.",
  status: "open",
  zoho_status: null,
  created_at: "",
  ...o,
});

describe("monitoring targets", () => {
  it("uses the industry defaults the owner chose", () => {
    expect(TARGETS).toEqual({
      denial_rate: 5,
      days_in_ar: 35,
      net_collection_rate: 96,
      practice_score: 80,
    });
  });
});

describe("Zoho task for a high alert", () => {
  it("names metric, change in points and the driver", () => {
    const t = zohoTaskFor(alert({}), { name: "Test Practice", crm_lead_id: null }, "https://x");
    expect(t.Description).toContain("2.5% → 17.5% (+15.0 points)");
    expect(t.Description).toContain("CARC 197 ×5");
    expect(t.Priority).toBe("High");
  });
  it("never includes dollar amounts, even for short-payment alerts", () => {
    const t = zohoTaskFor(
      alert({
        metric: "underpayment_usd",
        payer_name: null,
        prev_value: 1200,
        value: 9800,
        baseline_mean: 1000,
        drivers: [{ kind: "CPT", code: "92557", cnt: 12 }],
      }),
      { name: "Test Practice", crm_lead_id: "123" },
      "https://x",
    );
    const text = JSON.stringify(t);
    expect(text).not.toMatch(/\$\d/);
    expect(text).not.toContain("9800");
    expect(text).not.toContain("9,800");
    expect(t["$se_module"]).toBe("Leads");
  });
});

// Minimal fake of the database client: returns canned rows per table, records updates.
function fakeDb(tables: Record<string, unknown[]>) {
  const updates: { table: string; values: unknown }[] = [];
  const db = {
    updates,
    from(table: string) {
      const rows = tables[table] ?? [];
      const q: Record<string, unknown> = {};
      const chain = () => q;
      Object.assign(q, {
        select: chain,
        eq: chain,
        in: chain,
        is: chain,
        single: async () => ({ data: rows[0] ?? null }),
        update: (values: unknown) => {
          updates.push({ table, values });
          return { eq: async () => ({}) };
        },
        then: (res: (v: unknown) => void) => res({ data: rows }),
      });
      return q;
    },
  };
  return db;
}

describe("Zoho task timing for monthly monitoring", () => {
  it("creates no task when the published report is not a monthly monitoring audit", async () => {
    const { publishMonitoringFollowUps } = await import("@/backend/fns/monitoring.server");
    const db = fakeDb({
      audit_runs: [{ org_id: "o", monitoring_month: null }],
      monitoring_alerts: [alert({})],
    });
    expect(await publishMonitoringFollowUps(db as never, "run")).toEqual([]);
    expect(db.updates).toEqual([]);
  });
  it("on publish, a test practice's high alert is skipped, never sent", async () => {
    const { publishMonitoringFollowUps } = await import("@/backend/fns/monitoring.server");
    const db = fakeDb({
      audit_runs: [{ org_id: "o", monitoring_month: "2026-09-01" }],
      monitoring_alerts: [alert({})],
      organizations: [{ name: "Summit TEST", crm_lead_id: null, is_test: true }],
    });
    const out = await publishMonitoringFollowUps(db as never, "run");
    expect(out.map((r) => r.status)).toEqual(["skipped_test"]);
    expect(db.updates).toEqual([
      { table: "monitoring_alerts", values: { zoho_status: "skipped_test" } },
    ]);
  });
  it("the monthly job itself no longer creates Zoho tasks", async () => {
    const { runMonthlyMonitoring } = await import("@/backend/fns/monitoring.server");
    const db = { rpc: async () => ({ data: [], error: null }) };
    expect(await runMonthlyMonitoring(db as never)).toEqual({ runs: 0, alerts: 0 });
  });
});

describe("admin email for a monthly audit waiting for review", () => {
  it("links to the review queue and carries no practice name or figures", async () => {
    const { renderEmail } = await import("@/lib/email-templates");
    for (const reminder of [false, true]) {
      const e = renderEmail(
        "admin_monitoring_review",
        { practice: "Summit TEST", reminder } as never,
        "https://x",
      );
      const all = JSON.stringify(e);
      expect(all).toContain("https://x/admin/exclusions");
      expect(all).not.toContain("Summit TEST");
      expect(all).not.toMatch(/\$\d/);
    }
  });
});

describe("empty monitoring month", () => {
  it("skips No new data and never passes a missing run to the audit queue", async () => {
    const { runMonthlyMonitoring } = await import("@/backend/fns/monitoring.server");
    const rpc = vi.fn(async () => ({
      data: [
        {
          org_id: "synthetic-org",
          month: "2026-10-01",
          no_data: true,
          status: "skipped",
          reason: "No new data",
        },
      ],
      error: null,
    }));
    expect(await runMonthlyMonitoring({ rpc } as never)).toEqual({
      runs: 0,
      alerts: 0,
      skipped: [{ org_id: "synthetic-org", month: "2026-10-01", reason: "No new data" }],
    });
    expect(rpc).toHaveBeenCalledTimes(1);
  });
});
