import { expect, it } from "vitest";
import fixture from "../docs/tier2_regression_set.json";
import { comparisonBatchSize, mixedCaseOrder } from "../tools/tier2-batches";

it("orders all 204 cases once with a repeatable fixed seed", () => {
  const order = mixedCaseOrder(fixture.cases);
  expect(order).toEqual(mixedCaseOrder(fixture.cases));
  expect(new Set(order).size).toBe(204);
  expect([...order].sort((a, b) => a - b)).toEqual(Array.from({ length: 204 }, (_, i) => i));
  expect(order).not.toEqual(mixedCaseOrder(fixture.cases, 42));
});

it("mixes every finding type and controls in batches of 25", () => {
  const order = mixedCaseOrder(fixture.cases);
  for (let i = 0; i < order.length; i += comparisonBatchSize) {
    const batch = order.slice(i, i + comparisonBatchSize).map((index) => fixture.cases[index]);
    for (const type of ["overcoded_em", "undercoded_em", "unsupported_mod25"] as const)
      expect(batch.some((c) => c.expected[type])).toBe(true);
    expect(batch.some((c) => !Object.values(c.expected).some(Boolean))).toBe(true);
  }
});
