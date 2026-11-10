export type BinaryCase = { expected: boolean; predicted: boolean };
export function detection(cases: BinaryCase[]) {
  const tp = cases.filter((c) => c.expected && c.predicted).length;
  const fp = cases.filter((c) => !c.expected && c.predicted).length;
  const fn = cases.filter((c) => c.expected && !c.predicted).length;
  return {
    tp,
    fp,
    fn,
    positives: tp + fn,
    precision: tp + fp ? tp / (tp + fp) : null,
    recall: tp + fn ? tp / (tp + fn) : null,
  };
}
export function p95(values: number[]) {
  return values.length
    ? [...values].sort((a, b) => a - b)[Math.ceil(values.length * 0.95) - 1]
    : null;
}
/** Verified Sonnet 4.5 standard prices, USD/MTok; not an invoice or audit dollars. */
export function tokenCost(input: number, output: number) {
  if (!Number.isSafeInteger(input) || !Number.isSafeInteger(output) || input < 0 || output < 0)
    throw new Error("Invalid token counts");
  return (input * 3 + output * 15) / 1_000_000;
}
