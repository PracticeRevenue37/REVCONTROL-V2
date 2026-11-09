import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { compareGolden, goldenFailures } from "../tools/golden-compare";

const golden = JSON.parse(readFileSync("docs/golden_expected.json", "utf8"));
function fixture() {
  return {
    denials: {
      by_payer: ["Medicare", "Blue Cross"].map((payer) => ({ payer, ...golden.denials[payer] })),
    },
    coding: {
      mod25: Object.entries(golden.modifier25_rate).map(([provider, mod25_rate_pct]) => ({
        provider,
        mod25_rate_pct,
      })),
      em: ["Dr Alice Smith", "Dr Bob Lee"].map((provider) => ({
        provider,
        patient_type: "established",
        lines: golden.em_distribution[provider].established_em_lines,
        share_top2_pct: golden.em_distribution[provider].share_99214_99215_pct,
        benchmark_top2_pct: golden.em_distribution.benchmark_99214_99215_pct,
      })),
    },
    kpis: [
      { key: "days_in_ar", value: 45.7 },
      { key: "ar_over_90", value: 21.21 },
      { key: "net_collection_rate", value: 78.94 },
    ],
    revenue_cycle: { total_ar: 66000 },
    underpayments: { lines: 130, period_usd: 861.02 },
    headline: { usd: 1000, buckets: { recoverable_denials_usd: 100, underpayments_usd: 900 } },
  };
}
describe("CI golden failure gates", () => {
  it("accepts matching synthetic totals", () =>
    expect(goldenFailures(compareGolden(fixture(), golden, golden.totals))).toEqual([]));
  it("rejects an engine result changing the locked 130 lines", () => {
    const payload = fixture();
    payload.underpayments.lines = 132;
    expect(goldenFailures(compareGolden(payload, golden, golden.totals))).toContain(
      "underpaid_lines: actual 132, expected 130",
    );
  });
  it("rejects an engine result changing the locked $861.02", () => {
    const payload = fixture();
    payload.underpayments.period_usd = 872.58;
    expect(goldenFailures(compareGolden(payload, golden, golden.totals))).toContain(
      "underpayment_period_usd: actual 872.58, expected 861.02",
    );
  });
  it("rejects missing and nonnumeric dollar results", () => {
    const payload = fixture();
    payload.underpayments.period_usd = NaN;
    expect(
      compareGolden(payload, golden, golden.totals).find(
        (r) => r.metric === "underpayment_period_usd",
      )?.pass,
    ).toBe(false);
    expect(goldenFailures(compareGolden({}, golden, golden.totals)).length).toBeGreaterThan(0);
  });
});
