import type { ClaimFactor } from "./types";

/** Test oracle for the SQL-owned scoring policy, never used to calculate live scores. */
export function scoreOracle(factors: ClaimFactor[]): { score: number; top: ClaimFactor[] } {
  const unique = [...new Map(factors.map((f) => [`${f.key}:${f.line_no}`, f])).values()];
  const rule = Math.min(
    60,
    unique.filter((f) => f.category === "rule").reduce((sum, f) => sum + f.points, 0),
  );
  const maximum = (category: string) =>
    Math.max(0, ...unique.filter((f) => f.category === category).map((f) => f.points));
  return {
    score: Math.min(
      100,
      Math.round((rule + maximum("history") + maximum("authorization") + maximum("filing")) * 100) /
        100,
    ),
    top: unique
      .filter((f) => f.points > 0)
      .sort((a, b) => b.points - a.points || a.key.localeCompare(b.key) || a.line_no - b.line_no)
      .slice(0, 3),
  };
}
export function filingPoints(age: number, limit: number): number {
  if (limit <= 0) throw new Error("Filing policy required");
  return age > limit ? 30 : age >= limit * 0.9 ? 20 : age >= limit * 0.75 ? 10 : 0;
}
export function historicalPoints(denied: number, total: number): number {
  return total >= 20 ? Math.round((denied / total) * 2500) / 100 : 0;
}
export function preventionEligible(input: {
  fixed: boolean;
  submitted: boolean;
  ready: boolean;
  baseline_n: number;
  baseline_rate: number | null;
}): number {
  return input.fixed &&
    input.submitted &&
    input.ready &&
    input.baseline_n >= 20 &&
    input.baseline_rate !== null
    ? input.baseline_rate
    : 0;
}
