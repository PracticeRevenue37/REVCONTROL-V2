import { describe, expect, it } from "vitest";
import { appealTotals, pastDeadlineTotal } from "@/lib/appeals/totals";

const row = (expected: number, days_left: number | null, past = false, category = "coding") => ({
  expected, days_left, category, rate: 0.5, default_rate: 0.5,
  standard_estimate: past || category === "timely_filing" ? null : expected * 0.5,
});

describe("appeals past-deadline totals", () => {
  const rows = [row(3847.54, 5), row(57, -2, true), row(100, null), row(40, 0), row(80, -1, true, "timely_filing")];
  it("estimate excludes past-deadline rows but keeps today and no-deadline rows", () => {
    expect(appealTotals(rows).standard).toBe(1993.77);
  });
  it("past-deadline amount is shown separately, timely filing excluded", () => {
    expect(pastDeadlineTotal(rows)).toBe(28.5);
  });
});
