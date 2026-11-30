/** Display headline = sum of rounded Money map areas (falls back to stored headline when no areas). */
export function headlineTotal(
  h: { usd?: number | null; buckets?: Record<string, number> | null } | null | undefined,
): number | null {
  if (!h) return null;
  const areas = Object.values(h.buckets ?? {})
    .map(Number)
    .filter((v) => v > 0);
  return areas.length ? areas.reduce((s, v) => s + Math.round(v), 0) : (h.usd ?? null);
}

/** Tier 2's sample is the basis for its projection, not an additional opportunity. */
export function reportHeadline(p: Pick<import("@/types").ReportPayload, "meta" | "headline">) {
  return p.meta.tier === 2 ? (p.headline?.usd ?? null) : headlineTotal(p.headline);
}

const HEADLINE_BUCKET_KEYS = [
  "recoverable_denials_usd",
  "preventable_future_denials_usd",
  "underpayments_usd",
  "aged_ar_at_risk_usd",
  "em_undercoding_usd",
  "bundling_denials_avoidable_usd",
] as const;

const RUNNING_OPPORTUNITY_ENGINES = new Set([
  "ar",
  "denials",
  "underpayment",
  "em_distribution",
  "ncci",
]);

/** Same opportunity total on the running screen and the final report (never sums overlapping specialty/info items). */
export function runningOpportunityTotal(
  totals: Record<string, unknown> | null | undefined,
  doneEngines: Iterable<string>,
  findings: { engine: string; dollar_impact: number | null; direction: string | null }[],
): number {
  if (totals) {
    const buckets: Record<string, number> = {};
    let hasBucket = false;
    for (const key of HEADLINE_BUCKET_KEYS) {
      const raw = totals[key];
      if (raw !== undefined && raw !== null && Number.isFinite(Number(raw))) {
        buckets[key] = Number(raw);
        hasBucket = true;
      }
    }
    const storedUsd =
      totals["headline_usd"] !== undefined &&
      totals["headline_usd"] !== null &&
      Number.isFinite(Number(totals["headline_usd"]))
        ? Number(totals["headline_usd"])
        : null;
    if (hasBucket || storedUsd !== null) {
      return headlineTotal({ usd: storedUsd, buckets }) ?? 0;
    }
  }
  const doneSet = new Set(doneEngines);
  return findings
    .filter((f) => {
      if (!doneSet.has(f.engine) || !RUNNING_OPPORTUNITY_ENGINES.has(f.engine)) return false;
      if (f.engine === "em_distribution") return f.direction === "undercode";
      return f.direction === "lost_revenue" || f.direction === "undercode";
    })
    .reduce((s, f) => s + Math.max(0, Number(f.dollar_impact) || 0), 0);
}
