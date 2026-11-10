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
  underpaidLines?: { id: string; payer: string; cpt: string; dos: string }[];
  plantedClaims?: Record<string, string[]>;
};
export function goldenNumericFigures(golden: unknown): Record<string, number> {
  const figures: Record<string, number> = {};
  const visit = (value: unknown, path: string) => {
    if (typeof value === "number") figures[path] = value;
    else
      for (const [key, child] of Object.entries(Array.isArray(value) ? value : record(value)))
        visit(child, path ? `${path}.${key}` : key);
  };
  for (const [section, value] of Object.entries(record(golden)))
    if (section !== "change_notes") visit(value, section);
  return figures;
}
export function compareGolden(
  payload: unknown,
  golden: unknown,
  counts: { claims: number | null; claim_lines: number | null },
  observed?: GoldenObservations,
) {
  const underpayment = row(
    at(payload, "underpayments", "by_payer"),
    "payer",
    String(at(golden, "underpayment", "payer")),
  );
  const actual: Record<string, unknown> = {
    "totals.claims": counts.claims,
    "totals.claim_lines": counts.claim_lines,
    "ar.total_ar_usd": at(payload, "revenue_cycle", "total_ar"),
    "ar.ar_over_120_usd": row(at(payload, "revenue_cycle", "ar_buckets"), "bucket", "120+")
      ?.balance,
    "underpayment.underpaid_lines": underpayment?.lines,
    "underpayment.variance_usd": underpayment?.usd,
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
  const check = (metric: string, value: unknown, expected: unknown, pass: boolean) =>
    results.push({ metric, actual: value, expected, pass });
  const paid = observed?.underpaidLines;
  const cpts = at(golden, "underpayment", "cpts");
  check(
    "underpayment.source_line_count",
    paid?.length,
    at(golden, "underpayment", "underpaid_lines"),
    !!paid &&
      paid.length === at(golden, "underpayment", "underpaid_lines") &&
      new Set(paid.map((l) => l.id)).size === paid.length,
  );
  check(
    "underpayment.payer",
    paid?.map((l) => l.payer),
    at(golden, "underpayment", "payer"),
    !!paid?.length && paid.every((l) => l.payer === at(golden, "underpayment", "payer")),
  );
  check(
    "underpayment.cpts",
    paid?.map((l) => l.cpt),
    cpts,
    !!paid?.length &&
      Array.isArray(cpts) &&
      paid.every((l) => cpts.includes(l.cpt)) &&
      cpts.every((cpt) => paid.some((l) => l.cpt === cpt)),
  );
  const from = at(golden, "underpayment", "from_dos");
  check(
    "underpayment.from_dos",
    paid?.map((l) => l.dos),
    from,
    typeof from === "string" &&
      !!paid?.length &&
      paid.every((l) => /^\d{4}-\d{2}-\d{2}$/.test(l.dos) && l.dos >= from),
  );
  for (const [key, range] of Object.entries(record(at(golden, "planted_claim_ids")))) {
    const match = typeof range === "string" ? /^(CLM)(\d+)-(?:CLM)(\d+)$/.exec(range) : null;
    const start = Number(match?.[2]),
      end = Number(match?.[3]);
    const expected =
      match && end >= start && end - start < 10000
        ? Array.from({ length: end - start + 1 }, (_, i) => `${match[1]}${start + i}`)
        : [];
    const actual = observed?.plantedClaims?.[key];
    check(
      `planted_claim_ids.${key}`,
      actual,
      expected,
      !!actual &&
        expected.length > 0 &&
        actual.length === expected.length &&
        new Set(actual).size === actual.length &&
        expected.every((id) => actual.includes(id)),
    );
  }
  const recoverable = at(payload, "denials", "recoverable_usd");
  const denied = rows(at(payload, "denials", "by_payer")).map((r) => r.denied_usd);
  const deniedTotal = denied.reduce<number>((sum, value) => sum + Number(value), 0);
  check(
    "recoverable_denials_bounds",
    recoverable,
    `0..${deniedTotal}`,
    typeof recoverable === "number" &&
      Number.isFinite(recoverable) &&
      denied.length > 0 &&
      denied.every((v) => typeof v === "number" && Number.isFinite(v)) &&
      recoverable >= 0 &&
      recoverable <= deniedTotal,
  );
  rows(at(golden, "change_notes")).forEach((note, i) => {
    if (note.to === undefined || typeof note.field !== "string") return;
    const current = at(golden, ...note.field.split("."));
    const leaves = typeof note.to === "number" ? { value: note.to } : record(note.to);
    for (const [key, value] of Object.entries(leaves)) {
      const expected = typeof note.to === "number" ? current : record(current)[key];
      check(
        `change_notes.${i}.to.${key}`,
        value,
        expected,
        typeof value === "number" && value === expected,
      );
    }
  });
  return results;
}

export function goldenFailures(results: ReturnType<typeof compareGolden>) {
  return results
    .filter((r) => !r.pass)
    .map((r) => `${r.metric}: actual ${r.actual}, expected ${r.expected}`);
}
