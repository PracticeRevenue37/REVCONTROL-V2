import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { appealCategoryLabel, appealExportRow } from "@/lib/appeals/export";

const sql = (d: string) =>
  readdirSync(d)
    .filter((f) => f.endsWith(".sql"))
    .sort();

describe("backend migration copy", () => {
  it("has exactly one byte-identical copy per applied migration, numbered from 0001 with no gaps", () => {
    const live = sql("drizzle/migrations"),
      copy = sql("supabase-source/migrations");
    expect(copy.length).toBe(live.length);
    copy.forEach((f, i) => {
      expect(f.slice(0, 4)).toBe(String(i + 1).padStart(4, "0"));
      expect(readFileSync(`supabase-source/migrations/${f}`, "utf8")).toBe(
        readFileSync(`drizzle/migrations/${live[i]}`, "utf8"),
      );
    });
  });
});

describe("appeals CSV export", () => {
  it("uses readable category names", () => {
    expect(appealCategoryLabel("coding_bundling", "bundling_modifier")).toBe("Bundling / modifier");
    expect(appealCategoryLabel("prior_auth", "authorization")).toBe("Authorization");
    expect(appealCategoryLabel("eligibility", null)).toBe("Eligibility / coverage");
  });
  it("labels appeals that have not been started", () => {
    const r = appealExportRow({
      category: "prior_auth",
      letter: "authorization",
      status: "not_started",
    });
    expect(r).toMatchObject({
      category: "Authorization",
      letter: "Authorization",
      status: "Not started",
    });
  });
});
