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
