/** Test-only comparator; expected values remain in docs/golden_expected.json. */
export function compareGolden(
  payload: any,
  golden: any,
  counts: { claims: number | null; claim_lines: number | null },
) {
  const results: { metric: string; actual: unknown; expected: unknown; pass: boolean }[] = [];
  const check = (metric: string, actual: unknown, expected: number, tolerance = 0) => {
    results.push({
      metric,
      actual,
      expected,
      pass:
        typeof actual === "number" &&
        Number.isFinite(actual) &&
        Math.abs(actual - expected) <= tolerance,
    });
  };
  check("claims", counts.claims, golden.totals.claims);
  check("claim_lines", counts.claim_lines, golden.totals.claim_lines);
  for (const payer of ["Medicare", "Blue Cross"]) {
    const row = payload?.denials?.by_payer?.find((p: any) => p.payer === payer);
    for (const field of [
      "lines",
      "denied_lines",
      "denial_rate_lines_pct",
      "billed_usd",
      "denied_usd",
      "denial_rate_dollars_pct",
    ]) {
      check(`${payer}.${field}`, row?.[field], golden.denials[payer][field]);
    }
  }
  for (const [provider, expected] of Object.entries(golden.modifier25_rate)) {
    check(
      `${provider}.modifier25`,
      payload?.coding?.mod25?.find((p: any) => p.provider === provider)?.mod25_rate_pct,
      expected as number,
    );
  }
  for (const [provider, expected] of Object.entries(golden.em_distribution) as [string, any][]) {
    if (!expected || typeof expected !== "object") continue;
    const row = payload?.coding?.em?.find(
      (p: any) => p.provider === provider && p.patient_type === "established",
    );
    check(`${provider}.established_em_lines`, row?.lines, expected.established_em_lines);
    check(`${provider}.share_top2`, row?.share_top2_pct, expected.share_99214_99215_pct);
    check(
      `${provider}.benchmark_top2`,
      row?.benchmark_top2_pct,
      golden.em_distribution.benchmark_99214_99215_pct,
    );
  }
  const kpi = (key: string) => payload?.kpis?.find((k: any) => k.key === key)?.value;
  check("days_in_ar", kpi("days_in_ar"), golden.ar.days_in_ar);
  check("ar_over_90", kpi("ar_over_90"), golden.ar.ar_over_90_pct);
  check("net_collection_rate", kpi("net_collection_rate"), golden.ar.net_collection_rate_pct);
  check("total_ar", payload?.revenue_cycle?.total_ar, golden.ar.total_ar_usd);
  check("underpaid_lines", payload?.underpayments?.lines, golden.underpayment.underpaid_lines);
  check(
    "underpayment_period_usd",
    payload?.underpayments?.period_usd,
    golden.underpayment.variance_usd,
    0.005,
  );
  const buckets = payload?.headline?.buckets;
  const sum =
    buckets && Object.values(buckets).every((v) => typeof v === "number" && Number.isFinite(v))
      ? Object.values(buckets).reduce<number>((s, v) => s + Number(v), 0)
      : NaN;
  check("headline_equals_buckets", payload?.headline?.usd, sum, 0.005);
  const recoverable = buckets?.recoverable_denials_usd;
  const denied = golden.denials.Medicare.denied_usd + golden.denials["Blue Cross"].denied_usd;
  results.push({
    metric: "recoverable_denials_bounds",
    actual: recoverable,
    expected: `0..${denied}`,
    pass:
      typeof recoverable === "number" &&
      Number.isFinite(recoverable) &&
      recoverable >= 0 &&
      recoverable <= denied,
  });
  return results;
}

export function goldenFailures(results: ReturnType<typeof compareGolden>) {
  return results
    .filter((r) => !r.pass)
    .map((r) => `${r.metric}: actual ${r.actual}, expected ${r.expected}`);
}
