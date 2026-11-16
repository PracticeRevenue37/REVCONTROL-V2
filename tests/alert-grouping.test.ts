import { afterEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ALERT_KINDS, alertKind, runAdminAlertChecks, sendAlert } from "@/backend/fns/_shared/alerts.server";
import { productFlagDefaultOn } from "@/lib/product-operations";

// Minimal fake of the calls sendAlert makes; claim_ops_alert mirrors the SQL (1-hour throttle per key).
function fakeDb() {
  const state = new Map<string, number>();
  const emails: string[] = [];
  return {
    emails,
    state,
    from: (t: string) => ({
      select: () => ({
        eq: (_c: string, k: string) => ({
          maybeSingle: async () => ({
            data: t === "ops_alert_state" && state.has(k) ? { kind: k } : null,
          }),
        }),
      }),
      insert: async () => ({}),
    }),
    rpc: async (fn: string, a: Record<string, string>) => {
      if (fn === "publish_admin_alert") {
        const last = state.get(a.p_kind);
        if (last !== undefined && Date.now() - last < 3600000) return { data: false };
        state.set(a.p_kind, Date.now());
        emails.push(a.p_kind);
        return { data: true };
      }
      if (fn === "admin_emails") return { data: ["a@example.test"] };
      if (fn === "queue_email") emails.push(a.p_dedupe);
      return { data: null };
    },
  };
}

describe("admin alert grouping", () => {
  afterEach(() => vi.useRealTimers());
  it("allows another alert of the same kind exactly 60 minutes later", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-16T15:00:00Z"));
    const db = fakeDb();
    expect(
      await sendAlert(
        db as unknown as SupabaseClient,
        "reference_overdue",
        "x",
        "reference_overdue",
      ),
    ).toBe("sent");
    vi.advanceTimersByTime(3600000);
    expect(
      await sendAlert(
        db as unknown as SupabaseClient,
        "reference_overdue",
        "x",
        "reference_overdue",
      ),
    ).toBe("sent");
    expect(db.emails).toHaveLength(2);
  });
  it("different kinds are still sent separately", async () => {
    const db = fakeDb();
    await sendAlert(db as unknown as SupabaseClient, "reference_overdue", "x", "reference_overdue");
    expect(
      await sendAlert(
        db as unknown as SupabaseClient,
        "email_delivery_low",
        "y",
        "email_delivery_low",
      ),
    ).toBe("sent");
  });
  it("different issue keys and UTC midnight cannot bypass the same-type hourly cap", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-16T23:50:00Z"));
    const db = fakeDb();
    expect(await sendAlert(db as never, "failed_audit_run", "", "org-one")).toBe("sent");
    vi.advanceTimersByTime(3599999);
    expect(await sendAlert(db as never, "failed_audit_run", "", "org-two")).toBe("throttled");
    expect(db.emails).toHaveLength(1);
  });
  it("parallel callers share the same type slot", async () => {
    const db = fakeDb();
    const results = await Promise.all(Array.from({length: 8}, (_, i) => sendAlert(db as never, "reference_overdue", "", String(i))));
    expect(results.filter(x => x === "sent")).toHaveLength(1);
  });
  it.each(ALERT_KINDS)("never transports patient prose or issue identifiers for %s", async kind => {
    const rpc = vi.fn(async () => ({data: true}));
    await sendAlert({rpc} as never, kind, "Patient Jane; DOB 2000-01-01; claim ABC; $999", "private-id", 2);
    expect(rpc).toHaveBeenCalledWith("publish_admin_alert", {p_kind: kind, p_count: 2});
    expect(JSON.stringify(rpc.mock.calls)).not.toContain("Jane");
  });
  it("does not report a failed transactional enqueue as sent", async () => {
    expect(await sendAlert({rpc: async () => ({error: {code:"P0001"}})} as never, "qa_overdue", "", "")).toBe("failed");
  });
  it("extended alerts default OFF", () => expect(productFlagDefaultOn("admin_alerts_extended")).toBe(false));
  it("one CRM failure qualifies and uses the shared publisher", async () => {
    const rpc = vi.fn(async (name: string) => name === "admin_alert_counts" ? {data:[{kind:"crm_sync_failed",count:1}]} : name === "admin_alerts_for_job" ? {data:[]} : {data:true});
    await runAdminAlertChecks({rpc} as never);
    expect(rpc).toHaveBeenCalledWith("publish_admin_alert", {p_kind:"crm_sync_failed",p_count:1});
    expect(rpc).not.toHaveBeenCalledWith("queue_email", expect.anything());
  });
  it("old detector aliases map to the same global type", () => {
    expect(alertKind("failed_run")).toBe("failed_audit_run");
    expect(alertKind("reference_refresh")).toBe("reference_reload_failed");
    expect(alertKind("qa_backlog")).toBe("qa_overdue");
    expect(alertKind("unsafe_unknown")).toBeNull();
  });
  it("refuses hourly delivery when the reviewed detector is not installed", async () => {
    const rpc = vi.fn(async () => ({error: {code:"PGRST202"}}));
    expect(await runAdminAlertChecks({rpc} as never)).toEqual({ok:false,results:{}});
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("admin_alert_counts");
  });
});
