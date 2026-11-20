import { afterEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { evaluateAlerts, runV2AlertChecks, sendReferenceFailure } from "@/backend/fns/_shared/alerts.server";
import { productFlagDefaultOn } from "@/lib/product-operations";

const mockDb = (rpc: unknown) => ({ rpc }) as SupabaseClient;
afterEach(() => vi.unstubAllEnvs());

describe("v2 alert delivery", () => {
  it("dispatches only the eight scoped types and does not duplicate failed-run email", async () => {
    const rpc = vi.fn(async () => ({ data: null }));
    const result = await runV2AlertChecks(mockDb(rpc));
    expect(result.ok).toBe(true);
    expect(rpc.mock.calls).toEqual([
      "reference_reload_failed", "reference_overdue", "crm_sync_failed", "new_exclusion_match",
      "exclusion_review", "qa_overdue", "deletion_request", "tier2_worker_inactive",
    ].map(p_kind => ["publish_admin_alert_v2", { p_kind }]));
    expect(evaluateAlerts({ failed_jobs_1h: 5, reference_overdue: 3, queue_stale: 1 } as Parameters<typeof evaluateAlerts>[0])
      .map(a => a.kind)).toEqual(["queue_stale"]);
  });

  it("records the dataset, not caller prose, before trying the shared reference slot", async () => {
    vi.stubEnv("SLACK_WEBHOOK_URL", "");
    const rpc = vi.fn(async (name: string) => ({ data: name === "publish_admin_alert_v2" ? "Reference reload failures: 1 (icd10: 1)." : null }));
    expect(await sendReferenceFailure(mockDb(rpc), "icd10", "Patient Test DOB 2000-01-01")).toBe("sent");
    expect(rpc.mock.calls).toEqual([
      ["note_reference_alert_v2", { p_dataset: "icd10" }],
      ["publish_admin_alert_v2", { p_kind: "reference_reload_failed" }],
    ]);
  });

  it("keeps the old immediate reference notice available before v2 is installed", async () => {
    vi.stubEnv("SLACK_WEBHOOK_URL", "");
    const rpc = vi.fn(async (name: string) => name === "note_reference_alert_v2" ? { error: { code: "PGRST202" } }
      : { data: name === "claim_ops_alert" ? true : name === "admin_emails" ? ["admin@example.test"] : null });
    const from = () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }), insert: async () => ({}) });
    expect(await sendReferenceFailure({ rpc, from } as unknown as SupabaseClient, "leie", "Reload failed.")).toBe("sent");
    expect(rpc).toHaveBeenCalledWith("queue_email", expect.objectContaining({ p_to: "admin@example.test" }));
  });

  it("does not report a failed queue transaction as sent", async () => {
    const rpc = vi.fn(async (name: string, args: { p_kind: string }) => args.p_kind === "qa_overdue"
      ? { error: { code: "P0001" } } : { data: null });
    const result = await runV2AlertChecks(mockDb(rpc));
    expect(result.ok).toBe(false);
    expect(result.results.qa_overdue).toBe("failed");
    expect(result.results.deletion_request).toBe("throttled");
  });

  it("defaults the extended alert switch OFF", () => {
    type V2Flag = Extract<(typeof import("@/lib/product-operations").PRODUCT_FLAGS)[number], "admin_alerts_extended">;
    const flag: V2Flag = "admin_alerts_extended";
    expect(productFlagDefaultOn(flag)).toBe(false);
  });
});
