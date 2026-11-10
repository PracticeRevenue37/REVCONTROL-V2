import { expect, it } from "vitest";
import { detection, p95, tokenCost } from "../tools/chart-comparison-metrics";

it("precision and recall count true, false and missed positives separately", () => {
  expect(
    detection([
      { expected: true, predicted: true },
      { expected: false, predicted: true },
      { expected: true, predicted: false },
    ]),
  ).toEqual({ tp: 1, fp: 1, fn: 1, positives: 2, precision: 0.5, recall: 0.5 });
});
it("zero positive coverage is unavailable, not a perfect score", () => {
  expect(detection([{ expected: false, predicted: false }])).toEqual({
    tp: 0,
    fp: 0,
    fn: 0,
    positives: 0,
    precision: null,
    recall: null,
  });
});
it("p95 uses nearest-rank and handles no samples", () => {
  expect(p95(Array.from({ length: 20 }, (_, i) => i + 1))).toBe(19);
  expect(p95([])).toBeNull();
});
it("verified standard input/output rates yield $18 for one million each", () => {
  expect(tokenCost(1_000_000, 1_000_000)).toBe(18);
  expect(() => tokenCost(-1, 100)).toThrow();
});
