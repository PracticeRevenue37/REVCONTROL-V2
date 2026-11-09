import { expect, it, vi } from "vitest";
vi.stubEnv("REFRESH_TEST", "1");
import { leieFail, leieStart } from "../src/backend/fns/refresh-reference.server";
it("cleanup deletes only exact owned part tags and never updates shared dataset state", async () => {
  const filter = vi.fn(async () => ({ error: null }));
  const update = vi.fn();
  const db = {
    from: () => ({ delete: () => ({ in: filter }), update }),
    storage: { from: () => ({ remove: async () => ({ error: null }) }) },
  };
  await expect(
    leieFail(db as never, "SYNTH_%", 15001, new Error("LEIE_STAGE_FAILED")),
  ).rejects.toThrow("LEIE_STAGE_FAILED");
  expect(filter).toHaveBeenCalledWith("version", ["SYNTH_%#0", "SYNTH_%#15000"]);
  expect(update).not.toHaveBeenCalled();
});
it("download exceptions become fixed acquisition codes after owned cleanup", async () => {
  const calls: string[] = [];
  const db = {
    rpc: async (fn: string, args: { p_code?: string }) => {
      calls.push(`${fn}:${args.p_code ?? ""}`);
      return { data: "synthetic-run", error: null };
    },
    storage: {
      from: () => ({
        download: async () => {
          throw new Error("synthetic-private");
        },
      }),
    },
  };
  await expect(leieStart(db as never, "synthetic.csv")).rejects.toThrow("LEIE_DOWNLOAD_FAILED");
  expect(calls).toEqual(["ref_reload_begin:", "ref_reload_fail:LEIE_DOWNLOAD_FAILED"]);
});
