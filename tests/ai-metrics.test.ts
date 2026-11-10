import { expect, it } from "vitest";
import { recordedAiMetrics } from "../src/lib/ai-metrics";
it("uses all recorded reviews as the success denominator", () => {
  expect(
    recordedAiMetrics([
      { valid: true, latency_ms: 100 },
      { valid: false, latency_ms: null },
    ]),
  ).toEqual({ runs: 2, successRate: 50, latencySamples: 1, p95Ms: 100, costPerRun: null });
});
it("uses nearest-rank p95 and excludes invalid latency", () => {
  const rows = Array.from({ length: 20 }, (_, i) => ({ valid: true, latency_ms: (i + 1) * 100 }));
  expect(recordedAiMetrics([...rows, { valid: false, latency_ms: Infinity }])?.p95Ms).toBe(1900);
});
it("does not invent no-call percentages or unrecorded costs", () => {
  expect(recordedAiMetrics([])?.successRate).toBeNull();
  expect(recordedAiMetrics(null)).toBeNull();
  expect(recordedAiMetrics([{ valid: true, latency_ms: 100 }])?.costPerRun).toBeNull();
});
