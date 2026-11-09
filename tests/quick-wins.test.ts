import { describe, expect, it } from "vitest";
import {
  computeQuickWins,
  quickWinsFreeView,
  quickWinsPayload,
  QUICK_WIN_MAX,
} from "@/lib/quick-wins";
import { PRODUCT_FLAGS, productFlagDefaultOn } from "@/lib/product-operations";
import type { Finding } from "@/types";

let seq = 0;
const finding = (over: Partial<Finding>): Finding =>
  ({
    id: `f${++seq}`.padStart(36, "0"),
    title: "Finding",
    engine: "denials",
    direction: "overcode",
    category: "coding",
    severity: "medium",
    dollar_impact: 100,
    ...over,
  }) as Finding;

describe("computeQuickWins", () => {
  it("keeps only concrete dollar findings from allowed engines", () => {
    const wins = computeQuickWins([
      finding({ title: "good" }),
      finding({ title: "compliance", direction: "compliance" }),
      finding({ title: "info", direction: "info" }),
      finding({ title: "exclusion", engine: "exclusion" }),
      finding({ title: "chart", engine: "chart_review" }),
      finding({ title: "possible", category: "possible_match" }),
      finding({ title: "no dollars", dollar_impact: null }),
      finding({ title: "zero", dollar_impact: 0 }),
    ]);
    expect(wins.map((w) => w.title)).toEqual(["good"]);
  });

  it("caps at five, ordered by dollars with a deterministic tie-break", () => {
    const wins = computeQuickWins([
      finding({ id: "b".repeat(36), title: "tie-b", dollar_impact: 50 }),
      finding({ id: "a".repeat(36), title: "tie-a", dollar_impact: 50 }),
      ...Array.from({ length: 6 }, (_, i) =>
        finding({ title: `big-${i}`, dollar_impact: 1000 - i }),
      ),
    ]);
    expect(wins).toHaveLength(QUICK_WIN_MAX);
    expect(wins.map((w) => w.title)).toEqual(["big-0", "big-1", "big-2", "big-3", "big-4"]);
    const ties = computeQuickWins([
      finding({ id: "b".repeat(36), dollar_impact: 50 }),
      finding({ id: "a".repeat(36), dollar_impact: 50 }),
    ]);
    expect(ties.map((w) => w.finding_id)).toEqual(["a".repeat(36), "b".repeat(36)]);
  });

  it("returns fewer than five when fewer qualify and never invents filler", () => {
    expect(computeQuickWins([finding({}), finding({})])).toHaveLength(2);
    expect(computeQuickWins([])).toHaveLength(0);
  });
});

describe("quickWinsFreeView", () => {
  it("keeps titles, categories and count only — no dollars, fixes or finding ids", () => {
    const full = quickWinsPayload(
      computeQuickWins([
        finding({ title: "Missing modifier", dollar_impact: 420, fix: "Add modifier 25" }),
      ]),
    );
    const free = quickWinsFreeView(full);
    expect(free.count).toBe(1);
    expect(free.items[0]).toEqual({ title: "Missing modifier", category: "coding" });
    expect(JSON.stringify(free)).not.toContain("420");
    expect(JSON.stringify(free)).not.toContain("Add modifier 25");
    expect(JSON.stringify(free)).not.toContain("finding_id");
  });
});

describe("product switches", () => {
  it("quick wins, recovery autopilot and overturn suggestions are flags and default OFF", () => {
    for (const f of ["quick_wins", "recovery_autopilot", "overturn_rate_suggestions"] as const) {
      expect(PRODUCT_FLAGS).toContain(f);
      expect(productFlagDefaultOn(f)).toBe(false);
    }
  });
});
