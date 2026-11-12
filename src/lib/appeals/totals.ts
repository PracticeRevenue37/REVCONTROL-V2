/** Round to cents the way the database does (half away from zero), after clearing float noise. */
export function roundCents(n: number): number {
  const scaled = Number((Math.abs(n) * 100).toPrecision(12));
  return (Math.sign(n) * Math.round(scaled)) / 100;
}

type EstimateRow = {
  expected: number | null;
  rate: number;
  default_rate: number;
  standard_estimate: number | null;
};

/**
 * Appeals totals: sum the unrounded expected payments first, apply the rate, then round once —
 * the same order as the audit's denial estimate (round(sum(expected) x rate, 2)).
 */
export function appealTotals(rows: EstimateRow[]) {
  const counted = rows.filter((r) => r.standard_estimate !== null);
  const standard = roundCents(
    counted.reduce((s, r) => s + Number(r.expected ?? 0), 0) *
      Number(counted[0]?.default_rate ?? 0),
  );
  const learned = roundCents(
    counted.reduce((s, r) => s + Number(r.expected ?? 0) * Number(r.rate), 0),
  );
  return { standard, learned };
}

/** Open rows past their filing deadline (excluded from the estimate), at the standard rate, rounded once. */
export function pastDeadlineTotal(
  rows: (EstimateRow & { days_left: number | null; category: string })[],
) {
  const past = rows.filter(
    (r) => r.days_left !== null && r.days_left < 0 && r.category !== "timely_filing",
  );
  return roundCents(
    past.reduce((s, r) => s + Number(r.expected ?? 0), 0) * Number(past[0]?.default_rate ?? 0),
  );
}
