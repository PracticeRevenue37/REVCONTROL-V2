import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { sendAlert } from "@/backend/fns/_shared/alerts.server";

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
      if (fn === "claim_ops_alert") {
        if (state.has(a.p_kind)) return { data: false };
        state.set(a.p_kind, Date.now());
        return { data: true };
      }
      if (fn === "admin_emails") return { data: ["a@example.test"] };
      if (fn === "queue_email") emails.push(a.p_dedupe);
      return { data: null };
    },
  };
}

describe("admin alert grouping", () => {
  it("sends one alert of the same kind per day, even across hours", async () => {
    const db = fakeDb();
    expect(
      await sendAlert(
        db as unknown as SupabaseClient,
        "reference_overdue",
        "x",
        "reference_overdue",
      ),
    ).toBe("sent");
    db.state.forEach((_, k) => db.state.set(k, 0)); // pretend an hour passed
    expect(
      await sendAlert(
        db as unknown as SupabaseClient,
        "reference_overdue",
        "x",
        "reference_overdue",
      ),
    ).toBe("throttled");
    expect(db.emails).toHaveLength(1);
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
});
