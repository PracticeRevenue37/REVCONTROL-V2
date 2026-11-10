export type RecordedReview = { valid: boolean; latency_ms: unknown };
/** Recorded chart-review samples only; unknown costs must not be presented as zero. */
export function recordedAiMetrics(rows: RecordedReview[] | null) {
  if (rows === null) return null;
  const latencies = rows
    .flatMap((row) =>
      typeof row.latency_ms === "number" && Number.isFinite(row.latency_ms) && row.latency_ms > 0
        ? [row.latency_ms]
        : [],
    )
    .sort((a, b) => a - b);
  return {
    runs: rows.length,
    successRate: rows.length
      ? Math.round((rows.filter((row) => row.valid).length / rows.length) * 1000) / 10
      : null,
    latencySamples: latencies.length,
    p95Ms: latencies.length ? latencies[Math.ceil(latencies.length * 0.95) - 1] : null,
    costPerRun: null,
  };
}
