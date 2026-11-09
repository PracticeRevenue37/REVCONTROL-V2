import { describe, expect, it, vi } from "vitest";
vi.stubEnv("REFRESH_TEST", "1");
import { leieFailureCode, refresh } from "@/backend/fns/refresh-reference.server";
import { samAdvance, samStart } from "@/backend/fns/sam-reference.server";

function fake(run: unknown, packed: unknown[] = []) {
  const writes: { table: string; action: string }[] = [];
  const calls: { fn: string; args: unknown }[] = [];
  const db = {
    rpc: async (fn: string, args: unknown) => {
      calls.push({ fn, args });
      return {
        data:
          fn === "ref_reload_claim"
            ? run
            : fn === "ref_reload_begin"
              ? "synthetic-run"
              : fn === "sam_activate"
                ? 1
                : null,
        error: null,
      };
    },
    from: (table: string) => {
      const q = { eq: () => q, then: (resolve: (v: unknown) => void) => resolve({ error: null }) };
      return {
        delete: () => {
          writes.push({ table, action: "delete" });
          return q;
        },
        insert: async () => {
          writes.push({ table, action: "insert" });
          return { error: null };
        },
      };
    },
    storage: {
      from: () => ({
        download: async () => ({ data: new Blob([JSON.stringify(packed)]), error: null }),
        remove: async () => ({ error: null }),
      }),
    },
  };
  return { db, calls, writes };
}
const run = {
  id: "synthetic-run",
  status: "running",
  started_at: new Date().toISOString(),
  version: "SYNTHETIC",
  source_total: 1,
  processed_rows: 0,
};

describe("saved exclusion reloads", () => {
  it("keeps known LEIE stage failures and never records raw provider errors", () => {
    expect(leieFailureCode(new Error("LEIE_DOWNLOAD_FAILED"))).toBe("LEIE_DOWNLOAD_FAILED");
    expect(leieFailureCode(new Error("LEIE_STAGE_FAILED"))).toBe("LEIE_STAGE_FAILED");
    expect(leieFailureCode(new Error("private provider body"))).toBe("LEIE_RELOAD_FAILED");
  });
  it("SAM start reserves work without downloading or touching the active list", async () => {
    const f = fake(null);
    expect(await samStart(f.db as never)).toEqual({ id: "synthetic-run", status: "queued" });
    expect(f.calls).toEqual([{ fn: "ref_reload_begin", args: { p_dataset: "sam" } }]);
    expect(f.writes).toEqual([]);
  });
  it("one SAM tick imports one isolated part and saves the next offset", async () => {
    const f = fake(run, [
      ["Synthetica", "Testa", null, null, null, null, null, null, null, null, "SYNTH-1"],
    ]);
    expect(await samAdvance(f.db as never)).toEqual({ done: false, version: "SYNTHETIC", rows: 1 });
    expect(f.writes).toEqual([
      { table: "ref_sam_staging", action: "delete" },
      { table: "ref_sam_staging", action: "insert" },
    ]);
    expect(f.calls.at(-1)).toEqual({
      fn: "ref_reload_progress",
      args: { p_run: "synthetic-run", p_offset: 1 },
    });
  });
  it("SAM activates only after every part was copied", async () => {
    const f = fake({ ...run, processed_rows: 1 });
    expect(await samAdvance(f.db as never)).toEqual({ done: true, version: "SYNTHETIC", rows: 1 });
    expect(f.calls.at(-1)?.fn).toBe("sam_activate");
    expect(f.writes).toEqual([]);
  });
  it("a malformed SAM part records failure without modifying active rows", async () => {
    const f = fake(run, []);
    await expect(samAdvance(f.db as never)).rejects.toThrow("SAM_FILE_INCOMPLETE");
    expect(f.calls.at(-1)).toEqual({
      fn: "ref_reload_fail",
      args: { p_run: "synthetic-run", p_code: "SAM_FILE_INCOMPLETE" },
    });
    expect(f.writes).toEqual([]);
  });
  it("a reload older than two hours fails with a fixed reason", async () => {
    const f = fake({ ...run, started_at: new Date(Date.now() - 7200001).toISOString() });
    await expect(samAdvance(f.db as never)).rejects.toThrow("SAM_RELOAD_TIMEOUT");
    expect(f.calls.at(-1)?.args).toEqual({ p_run: "synthetic-run", p_code: "SAM_RELOAD_TIMEOUT" });
  });
  it("manual OIG download uses the same single-run reservation as scheduling", async () => {
    const db = { rpc: vi.fn(async () => ({ data: null, error: null })) };
    expect(await refresh(db as never, "leie", null, null, null)).toEqual({ status: "running" });
    expect(db.rpc).toHaveBeenCalledWith("ref_reload_begin", { p_dataset: "leie" });
  });
});
