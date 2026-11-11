import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadSavedMapping } from "../src/backend/fns/parse-file.server";

const mapping = (
  pm_system: string | null,
  org_id: string | null = "test",
  report_type = "charge_detail",
) => ({
  pm_system,
  org_id,
  report_type,
  mapping: { Code: "cpt" },
  header_signature: "code|date|amount",
});
function database(pm: string | null, saved: ReturnType<typeof mapping>[], error = false) {
  const filters: Record<string, string> = {};
  const db = {
    from(table: string) {
      const query = {
        select: () => query,
        eq: (key: string, value: string) => {
          filters[key] = value;
          return query;
        },
        or: () => query,
        order: () => query,
        single: async () => ({
          data: { pm_system: pm },
          error: error ? { message: "synthetic" } : null,
        }),
        range: async (start: number, end: number) => {
          expect(table).toBe("column_mappings");
          return {
            data: saved
              .filter(
                (s) =>
                  s.report_type === filters.report_type &&
                  s.header_signature === filters.header_signature,
              )
              .slice(start, end + 1),
            error: null,
          };
        },
      };
      return query;
    },
  } as unknown as SupabaseClient;
  return db;
}
const load = (db: SupabaseClient) =>
  loadSavedMapping(db, "test", "code|date|amount", "charge_detail");
describe("saved column mapping PM isolation", () => {
  it("matches normalized PM as well as header and report type", async () => {
    const correct = mapping("  ATHENAHEALTH ");
    expect(await load(database("athenahealth", [mapping("Epic"), correct]))).toEqual(correct);
  });
  it("never falls back for known PM, even to unknown PM templates", async () => {
    expect(await load(database("Epic", [mapping(null), mapping("Athenahealth")]))).toBeUndefined();
  });
  it.each([null, "", " ", "Unknown", "Other"])(
    "allows header-only PM fallback for unknown %s",
    async (pm) => {
      const saved = mapping("Epic");
      expect(await load(database(pm, [saved]))).toEqual(saved);
    },
  );
  it("keeps report types isolated", async () => {
    expect(
      await load(database("Epic", [mapping("Epic", "test", "payment_detail")])),
    ).toBeUndefined();
  });
  it("prefers practice mappings over newer global templates", async () => {
    const own = mapping("Epic");
    expect(await load(database("Epic", [mapping("Epic", null), own]))).toEqual(own);
  });
  it("finds a PM match beyond five newer wrong-PM templates and across pages", async () => {
    const correct = mapping("Epic", null);
    expect(
      await load(
        database("Epic", [...Array.from({ length: 1001 }, () => mapping("Athenahealth")), correct]),
      ),
    ).toEqual(correct);
  });
  it("does not treat PM lookup failure as unknown", async () => {
    await expect(load(database(null, [mapping("Epic")], true))).rejects.toThrow();
  });
});
