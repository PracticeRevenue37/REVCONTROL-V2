import { describe, expect, it, vi } from "vitest";
import { purge, processRetention } from "@/backend/fns/daily-jobs.server";

function fixture(paths = ["33333333-3333-4333-8333-333333333333/raw"]) {
  const remove = vi.fn(async (_paths: string[]) => ({ error: null as unknown }));
  const rpc = vi.fn(async (name: string, _args?: unknown): Promise<{ data: unknown; error: unknown }> => ({ data: name === "purge_practice_data" ? "purge-id" : "completed", error: null }));
  const db = {
    rpc, storage: { from: () => ({ remove }) },
    from: (table: string) => {
      const q = { select: () => q, eq: () => q,
        single: async () => ({ data: { pending_paths: paths, status: "pending" }, error: null }),
        maybeSingle: async () => ({ data: { value: false }, error: null }),
        insert: async () => ({ error: null }),
        then: (resolve: (v: unknown) => unknown) => Promise.resolve(resolve({ data: [], error: null })),
      };
      return q;
    },
  };
  return { db: db as never, rpc, remove };
}
const org = "33333333-3333-4333-8333-333333333333";
describe("durable retention cleanup", () => {
  it("does not call storage or purge SQL when the switch is off", async () => {
    const f = fixture();
    expect(await processRetention(f.db, true)).toEqual({ completed: 0, held: 0, pending: 0 });
    expect(f.rpc).not.toHaveBeenCalled(); expect(f.remove).not.toHaveBeenCalled();
  });
  it("commits the data purge before removing storage, then acknowledges completion", async () => {
    const f = fixture();
    expect(await purge(f.db, org, "deletion_request", true, "request-id")).toEqual({ status: "completed" });
    expect(f.rpc.mock.calls[0]).toEqual(["purge_practice_data", { p_org: org, p_reason: "deletion_request", p_request: "request-id" }]);
    expect(f.rpc.mock.invocationCallOrder[0]).toBeLessThan(f.remove.mock.invocationCallOrder[0]!);
    expect(f.rpc.mock.calls[1]).toEqual(["retention_finish_batch", { p_purge: "purge-id", p_paths: [`${org}/raw`], p_failed: false }]);
  });
  it("never acknowledges failed or uncertain storage deletion", async () => {
    const f = fixture(); f.remove.mockRejectedValueOnce(new Error("private storage details"));
    f.rpc.mockResolvedValueOnce({ data: "purge-id", error: null }).mockResolvedValueOnce({ data: "pending", error: null });
    expect(await purge(f.db, org, "retention", true)).toEqual({ status: "pending" });
    expect(f.rpc.mock.calls[1]).toEqual(["retention_finish_batch", { p_purge: "purge-id", p_paths: [], p_failed: true }]);
  });
  it("limits each removal to 100 paths and resumes pending batches", async () => {
    const f = fixture(Array.from({ length: 101 }, (_, i) => `${org}/${i}`));
    f.rpc.mockResolvedValueOnce({ data: "purge-id", error: null }).mockResolvedValueOnce({ data: "pending", error: null });
    expect(await purge(f.db, org, "retention", true)).toEqual({ status: "pending" });
    expect(f.remove.mock.calls[0]?.[0]).toHaveLength(100);
  });
  it("refuses a path from another practice before touching storage", async () => {
    const f = fixture(["other-practice/raw"]);
    await expect(purge(f.db, org, "retention", true)).rejects.toThrow("RETENTION_PATH_INVALID");
    expect(f.remove).not.toHaveBeenCalled();
  });
  it("holds a detailed saved report without deleting anything", async () => {
    const f = fixture(); f.rpc.mockResolvedValueOnce({ data: null, error: { message: "RETENTION_SAVED_DETAIL_HOLD" } });
    expect(await purge(f.db, org, "retention", true)).toEqual({ status: "held", reason: "RETENTION_SAVED_DETAIL_HOLD" });
    expect(f.remove).not.toHaveBeenCalled();
  });
});
