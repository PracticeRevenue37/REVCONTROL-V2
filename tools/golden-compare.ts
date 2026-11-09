/** Test-only: every numeric result in the authoritative fixture must have an observation. */
const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
const at = (value: unknown, ...path: string[]): unknown =>
  path.reduce((v, key) => record(v)[key], value);
const rows = (value: unknown) => (Array.isArray(value) ? value.map(record) : []);
const row = (value: unknown, key: string, name: string) => rows(value).find((r) => r[key] === name);
export type GoldenObservations = {
  providerLines: Record<string, number>;
  engines: Record<string, unknown>;
};
export function goldenNumericFigures(golden: unknown): Record<string, number> {
  const figures: Record<string, number> = {};
  const visit = (value: unknown, path: string) => {
    if (typeof value === "number") figures[path] = value;
    else
      for (const [key, child] of Object.entries(record(value)))
        visit(child, path ? `${path}.${key}` : key);
  };
  for (const section of [
    "totals",
    "denials",
    "em_distribution",
    "modifier25_rate",
    "ar",
    "hygiene",
    "underpayment",
  ])
    visit(at(golden, section), section);
  return figures;
}
export function compareGolden(
  payload: unknown,
  golden: unknown,
  counts: { claims: number | null; claim_lines: number | null },
  observed?: GoldenObservations,
) {
  const actual: Record<string, unknown> = {
    "totals.claims": counts.claims,
    "totals.claim_lines": counts.claim_lines,
    "ar.total_ar_usd": at(payload, "revenue_cycle", "total_ar"),
    "ar.ar_over_120_usd": row(at(payload, "revenue_cycle", "ar_buckets"), "bucket", "120+")
      ?.balance,
    "underpayment.underpaid_lines": at(payload, "underpayments", "lines"),
    "underpayment.variance_usd": at(payload, "underpayments", "period_usd"),
  };
  for (const payer of Object.keys(record(at(golden, "denials"))).filter(
    (p) => p !== "by_category_lines",
  )) {
    const payerRow = row(at(payload, "denials", "by_payer"), "payer", payer);
    for (const key of Object.keys(record(at(golden, "denials", payer))))
      actual[`denials.${payer}.${key}`] = payerRow?.[key];
  }
  for (const category of Object.keys(record(at(golden, "denials", "by_category_lines"))))
    actual[`denials.by_category_lines.${category}`] = row(
      at(payload, "denials", "top_reasons"),
      "category",
      category,
    )?.lines;
  for (const provider of Object.keys(record(at(golden, "totals", "lines_per_provider")))) {
    actual[`totals.lines_per_provider.${provider}`] = observed?.providerLines[provider];
    actual[`modifier25_rate.${provider}`] = row(
      at(payload, "coding", "mod25"),
      "provider",
      provider,
    )?.mod25_rate_pct;
    const em = rows(at(payload, "coding", "em")).find(
      (r) => r.provider === provider && r.patient_type === "established",
    );
    actual[`em_distribution.${provider}.established_em_lines`] = em?.lines;
    actual[`em_distribution.${provider}.share_99214_99215_pct`] = em?.share_top2_pct;
    actual[`hygiene.unspecified_dx_share_pct.${provider}`] = row(
      at(observed?.engines, "icd10", "unspecified_by_provider"),
      "provider",
      provider,
    )?.unspecified_pct;
    actual[`hygiene.median_charge_lag_days.${provider}`] = row(
      at(observed?.engines, "hygiene", "charge_lag"),
      "provider",
      provider,
    )?.median_days;
  }
  const emRows = rows(at(payload, "coding", "em")).filter((r) => r.patient_type === "established");
  actual["em_distribution.benchmark_99214_99215_pct"] =
    emRows.length && emRows.every((r) => r.benchmark_top2_pct === emRows[0]?.benchmark_top2_pct)
      ? emRows[0]?.benchmark_top2_pct
      : undefined;
  for (const [field, key] of [
    ["days_in_ar", "days_in_ar"],
    ["ar_over_90_pct", "ar_over_90"],
    ["net_collection_rate_pct", "net_collection_rate"],
  ]) {
    actual[`ar.${field}`] = row(at(payload, "kpis"), "key", key)?.value;
  }
  actual["hygiene.duplicate_lines"] = at(observed?.engines, "hygiene", "duplicate_lines");
  actual["hygiene.missing_dx_lines"] = at(observed?.engines, "icd10", "missing_dx_lines");
  actual["hygiene.derm_two_primary_biopsies_claims"] = at(
    observed?.engines,
    "specialty",
    "biopsy_primary_codes",
  );
  actual["hygiene.derm_17004_with_17000_claims"] = at(
    observed?.engines,
    "specialty",
    "premalignant_destruction",
  );
  const results = Object.entries(goldenNumericFigures(golden)).map(([metric, expected]) => ({
    metric,
    actual: actual[metric],
    expected: expected as unknown,
    pass:
      typeof actual[metric] === "number" &&
      Number.isFinite(actual[metric]) &&
      Math.abs(Number(actual[metric]) - expected) <= (metric.endsWith("_usd") ? 0.005 : 0),
  }));
  const scope = (metric: string, value: unknown, expected: unknown) =>
    results.push({
      metric,
      actual: value,
      expected,
      pass: value === expected && value !== undefined,
    });
  scope(
    "period.start",
    at(payload, "meta", "period_start"),
    at(golden, "period") instanceof Array ? (at(golden, "period") as unknown[])[0] : undefined,
  );
  scope(
    "period.end",
    at(payload, "meta", "period_end"),
    at(golden, "period") instanceof Array ? (at(golden, "period") as unknown[])[1] : undefined,
  );
  scope("ar.as_of", at(payload, "revenue_cycle", "ar_as_of"), at(golden, "as_of"));
  const buckets = Object.values(record(at(payload, "headline", "buckets")));
  const sum =
    buckets.length && buckets.every((v) => typeof v === "number" && Number.isFinite(v))
      ? buckets.reduce<number>((s, v) => s + Number(v), 0)
      : NaN;
  const headline = at(payload, "headline", "usd");
  results.push({
    metric: "headline_equals_buckets",
    actual: headline,
    expected: sum,
    pass: typeof headline === "number" && Number.isFinite(sum) && Math.abs(headline - sum) <= 0.005,
  });
  return results;
}

export function goldenFailures(results: ReturnType<typeof compareGolden>) {
  return results
    .filter((r) => !r.pass)
    .map((r) => `${r.metric}: actual ${r.actual}, expected ${r.expected}`);
}
