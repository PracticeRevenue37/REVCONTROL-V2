import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  compareGolden,
  goldenFailures,
  goldenNumericFigures,
  type GoldenObservations,
} from "../tools/golden-compare";

const golden = JSON.parse(readFileSync("docs/golden_expected.json", "utf8"));
function fixture() {
  return {
    denials: {
      recoverable_usd: 100,
      by_payer: ["Medicare", "Blue Cross"].map((payer) => ({ payer, ...golden.denials[payer] })),
      top_reasons: Object.entries(golden.denials.by_category_lines).map(([category, lines]) => ({
        category,
        lines,
      })),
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
    meta: { period_start: golden.period[0], period_end: golden.period[1] },
    revenue_cycle: {
      total_ar: 66000,
      ar_as_of: golden.as_of,
      ar_buckets: [{ bucket: "120+", balance: 9000 }],
    },
    underpayments: {
      lines: 755,
      period_usd: 4896.72,
      by_payer: [{ payer: "Blue Cross", lines: 130, usd: 861.02 }],
    },
    headline: { usd: 1000, buckets: { recoverable_denials_usd: 100, underpayments_usd: 900 } },
  };
}
function observations(): GoldenObservations {
  return {
    providerLines: { ...golden.totals.lines_per_provider },
    engines: {
      hygiene: {
        duplicate_lines: 6,
        charge_lag: Object.entries(golden.hygiene.median_charge_lag_days).map(
          ([provider, median_days]) => ({ provider, median_days }),
        ),
      },
      icd10: {
        missing_dx_lines: 10,
        unspecified_by_provider: Object.entries(golden.hygiene.unspecified_dx_share_pct).map(
          ([provider, unspecified_pct]) => ({ provider, unspecified_pct }),
        ),
      },
      specialty: { biopsy_primary_codes: 8, premalignant_destruction: 5 },
    },
    underpaidLines: Array.from({ length: 130 }, (_, i) => ({
      id: `line-${i}`,
      payer: "Blue Cross",
      cpt: i % 2 ? "99214" : "11102",
      dos: "2026-03-01",
    })),
    plantedClaims: {
      derm_two_primary_biopsies: Array.from({ length: 8 }, (_, i) => `CLM${501401 + i}`),
      derm_17004_with_17000: Array.from({ length: 5 }, (_, i) => `CLM${501409 + i}`),
      missing_dx: Array.from({ length: 10 }, (_, i) => `CLM${501414 + i}`),
      duplicates: Array.from({ length: 6 }, (_, i) => `CLM${501424 + i}`),
    },
  };
}
describe("CI golden failure gates", () => {
  it("accepts matching synthetic totals", () =>
    expect(goldenFailures(compareGolden(fixture(), golden, golden.totals, observations()))).toEqual(
      [],
    ));
  it("rejects an engine result changing the locked 130 lines", () => {
    const payload = fixture();
    payload.underpayments.by_payer[0].lines = 132;
    expect(goldenFailures(compareGolden(payload, golden, golden.totals))).toContain(
      "underpayment.underpaid_lines: actual 132, expected 130",
    );
  });
  it("rejects an engine result changing the locked $861.02", () => {
    const payload = fixture();
    payload.underpayments.by_payer[0].usd = 872.58;
    expect(goldenFailures(compareGolden(payload, golden, golden.totals))).toContain(
      "underpayment.variance_usd: actual 872.58, expected 861.02",
    );
  });
  it("rejects missing and nonnumeric dollar results", () => {
    const payload = fixture();
    payload.underpayments.by_payer[0].usd = NaN;
    expect(
      compareGolden(payload, golden, golden.totals).find(
        (r) => r.metric === "underpayment.variance_usd",
      )?.pass,
    ).toBe(false);
    expect(goldenFailures(compareGolden({}, golden, golden.totals)).length).toBeGreaterThan(0);
  });
  for (const [metric, value] of Object.entries(goldenNumericFigures(golden))) {
    it(`rejects changed expected figure ${metric}`, () => {
      const changed = structuredClone(golden);
      const parts = metric.split(".");
      const field = parts.pop();
      if (!field) throw new Error("Missing metric field");
      let parent = changed;
      for (const part of parts) parent = parent[part];
      parent[field] = value + 1;
      expect(
        compareGolden(fixture(), changed, golden.totals, observations()).find(
          (r) => r.metric === metric,
        )?.pass,
      ).toBe(false);
    });
  }
  it("fails when additional engine observations are missing", () => {
    expect(
      compareGolden(fixture(), golden, golden.totals).find(
        (r) => r.metric === "hygiene.duplicate_lines",
      )?.pass,
    ).toBe(false);
  });
  it("never substitutes whole-practice totals for a missing Blue Cross result", () => {
    const payload = fixture();
    payload.underpayments.lines = 130;
    payload.underpayments.period_usd = 861.02;
    payload.underpayments.by_payer = [];
    expect(
      compareGolden(payload, golden, golden.totals).find(
        (result) => result.metric === "underpayment.variance_usd",
      )?.pass,
    ).toBe(false);
  });
  it("pins the fixture snapshot date without changing the period or dollar target", () => {
    expect(golden.as_of).toBe("2026-09-15");
    expect(golden.underpayment.variance_usd).toBe(861.02);
  });
  it("rejects an unobserved future numeric array field", () => {
    const changed = { ...golden, new_results: [42] };
    expect(
      compareGolden(fixture(), changed, golden.totals, observations()).find(
        (r) => r.metric === "new_results.0",
      )?.pass,
    ).toBe(false);
  });
  for (const [field, value] of [
    ["payer", "Medicare"],
    ["cpt", "99213"],
    ["dos", "2026-02-28"],
  ] as const) {
    it(`rejects incorrect underpayment ${field}`, () => {
      const observed = observations();
      const line = observed.underpaidLines?.[0];
      if (!line) throw new Error("Missing fixture line");
      line[field] = value;
      expect(
        compareGolden(fixture(), golden, golden.totals, observed).find(
          (r) =>
            r.metric ===
            `underpayment.${field === "dos" ? "from_dos" : field === "cpt" ? "cpts" : field}`,
        )?.pass,
      ).toBe(false);
    });
  }
  for (const key of Object.keys(golden.planted_claim_ids)) {
    it(`rejects same count with wrong planted member ${key}`, () => {
      const observed = observations();
      const claims = observed.plantedClaims?.[key];
      if (!claims) throw new Error("Missing fixture claims");
      claims[0] = "CLM999999";
      expect(
        compareGolden(fixture(), golden, golden.totals, observed).find(
          (r) => r.metric === `planted_claim_ids.${key}`,
        )?.pass,
      ).toBe(false);
    });
  }
  it("rejects recoverable denials above denied dollars", () => {
    const payload = fixture();
    payload.denials.recoverable_usd = 50528;
    expect(
      compareGolden(payload, golden, golden.totals, observations()).find(
        (r) => r.metric === "recoverable_denials_bounds",
      )?.pass,
    ).toBe(false);
  });
  it("rejects inconsistent approved change-note values", () => {
    const changed = structuredClone(golden);
    changed.change_notes[1].to = 25;
    expect(
      compareGolden(fixture(), changed, golden.totals, observations()).find(
        (r) => r.metric === "change_notes.1.to.value",
      )?.pass,
    ).toBe(false);
  });
});
