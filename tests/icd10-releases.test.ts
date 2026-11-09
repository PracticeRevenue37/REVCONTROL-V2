import { describe, expect, it } from "vitest";
import { ICD10_RELEASES, identifyIcd10Release, parseIcd10Order } from "@/lib/icd10-releases";
import { advanceIcd10 } from "@/backend/fns/icd10-reference.server";
describe("official ICD-10 release boundaries", () => {
  it("October FY2026 covers October 1 through March 31", () => {
    expect(ICD10_RELEASES["FY2026-October"].start).toBe("2025-10-01");
    expect(ICD10_RELEASES["FY2026-October"].end).toBe("2026-04-01");
  });
  it("April FY2026 covers April 1 through September 30", () => {
    expect(ICD10_RELEASES["FY2026-April"].start).toBe("2026-04-01");
    expect(ICD10_RELEASES["FY2026-April"].end).toBe("2026-10-01");
  });
  it("FY2027 begins October 1 without upload-date inference", () => {
    expect(ICD10_RELEASES["FY2027-October"].start).toBe("2026-10-01");
    expect(ICD10_RELEASES["FY2027-October"].end).toBeNull();
  });
  it("requires an identifiable official release rather than today", () => {
    expect(() => identifyIcd10Release("arbitrary.csv", null)).toThrow("ICD10_RELEASE_REQUIRED");
    expect(identifyIcd10Release("icd10cm_order_2026.txt", null)).toBe("FY2026-October");
    expect(identifyIcd10Release("icd10cm_order_2026.txt", "FY2026-April")).toBe("FY2026-April");
  });
  it("rejects damaged order records", () => {
    expect(() => parseIcd10Order("bad row")).toThrow("ICD10_ORDER_INVALID");
  });
});
describe("saved ICD-10 import steps", () => {
  it("copies one bounded part and records progress without activating", async () => {
    const calls: string[] = [];
    const sizes: number[] = [];
    const rows = Array.from({ length: 5000 }, (_, i) => ({
      code: String(i),
      description: "Synthetic",
      billable: true,
      is_unspecified: false,
    }));
    const db = {
      rpc: async (fn: string) => {
        calls.push(fn);
        return {
          data:
            fn === "icd10_release_claim"
              ? {
                  id: "SYNTH",
                  started_at: new Date().toISOString(),
                  processed_rows: 0,
                  expected_rows: 10000,
                  staged_path: "synthetic",
                }
              : null,
          error: null,
        };
      },
      storage: {
        from: () => ({
          download: async () => ({ data: new Blob([JSON.stringify(rows)]), error: null }),
        }),
      },
      from: () => ({
        upsert: async (part: unknown[]) => {
          sizes.push(part.length);
          return { error: null };
        },
      }),
    };
    expect(await advanceIcd10(db as never)).toEqual({ done: false });
    expect(sizes).toEqual(Array(10).fill(500));
    expect(calls).toEqual(["icd10_release_claim", "icd10_release_progress"]);
  });
  it("activates only after all expected rows have been copied", async () => {
    const calls: string[] = [];
    const db = {
      rpc: async (fn: string) => {
        calls.push(fn);
        return {
          data:
            fn === "icd10_release_claim"
              ? {
                  id: "SYNTH",
                  started_at: new Date().toISOString(),
                  processed_rows: 10000,
                  expected_rows: 10000,
                }
              : null,
          error: null,
        };
      },
    };
    expect(await advanceIcd10(db as never)).toEqual({ done: true });
    expect(calls).toEqual(["icd10_release_claim", "icd10_release_activate"]);
  });
  it("fails an incomplete saved part without activating", async () => {
    const calls: string[] = [];
    const db = {
      rpc: async (fn: string) => {
        calls.push(fn);
        return {
          data:
            fn === "icd10_release_claim"
              ? {
                  id: "SYNTH",
                  started_at: new Date().toISOString(),
                  processed_rows: 0,
                  expected_rows: 10000,
                  staged_path: "synthetic",
                }
              : null,
          error: null,
        };
      },
      storage: {
        from: () => ({ download: async () => ({ data: new Blob(["[]"]), error: null }) }),
      },
    };
    await expect(advanceIcd10(db as never)).rejects.toThrow("ICD10_PART_INCOMPLETE");
    expect(calls).toEqual(["icd10_release_claim", "icd10_release_fail"]);
  });
});
