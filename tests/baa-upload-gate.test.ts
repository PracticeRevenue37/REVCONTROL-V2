import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { syncConnection } from "../src/backend/fns/connectors.server";

describe("pre-BAA upload blocking (BAA Section 8.2)", () => {
  it("skips connector sync with BAA_REQUIRED before any remote fetch or storage upload", async () => {
    const upload = vi.fn();
    const rpc = vi.fn();
    const updateSyncRun = vi.fn().mockResolvedValue({ error: null });
    const db = {
      storage: { from: () => ({ upload, remove: vi.fn() }) },
      rpc,
      from: (table: string) => {
        if (table === "sync_runs") {
          return {
            insert: () => ({
              select: () => ({ single: async () => ({ data: { id: "run-1" }, error: null }) }),
            }),
            update: (vals: unknown) => ({ eq: () => updateSyncRun(vals) }),
          };
        }
        if (table === "baa_agreements") {
          const chain = {
            select: () => chain,
            eq: () => chain,
            not: () => chain,
            limit: () => chain,
            maybeSingle: async () => ({ data: null, error: null }),
          };
          return chain;
        }
        if (table === "connections") {
          return { update: () => ({ eq: async () => ({ error: null }) }) };
        }
        throw new Error(`Unexpected table read before BAA check: ${table}`);
      },
    } as unknown as SupabaseClient;

    const res = await syncConnection(
      db,
      {
        id: "conn-1",
        org_id: "org-1",
        type: "drop_folder",
        vendor: "Synthetic",
        status: "active",
        last_sync_at: null,
        drop_path: "org-1/drop",
        secret_ref: null,
        intake_purpose: "audit",
      },
      "manual",
    );
    expect(res).toMatchObject({ status: "skipped", code: "BAA_REQUIRED", files: 0 });
    expect(upload).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });
});