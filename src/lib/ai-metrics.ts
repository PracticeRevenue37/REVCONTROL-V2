export type RecordedReview = { valid: boolean; latency_ms: unknown };
export type CostRun = { id: string; tier: number; status: string; finished_at: string | null };
export type CostEncounter = { id: string; run_id: string; review_status: string };
export type CostReview = {
  sample_encounter_id: string;
  input_tokens: number | null;
  output_tokens: number | null;
};
export type CostSession = {
  encounter_id: string;
  active_seconds: number | null;
  completed_at: string | null;
};
export type CostSetting = { key: string; value: unknown };
export type SummaryCall = { run_id: string | null; status: string; input_tokens: number | null; output_tokens: number | null };
export function recordedSummaryCost(calls: SummaryCall[], settings: CostSetting[], runs: CostRun[]) {
  const input = settings.find(s => s.key === "cost.token_price_input_per_mtok")?.value;
  const output = settings.find(s => s.key === "cost.token_price_output_per_mtok")?.value;
  if (!nonnegative(input) || !nonnegative(output)) return null;
  const groups = new Map<string, SummaryCall[]>();
  for (const call of calls) {
    if (call.run_id && !runs.some(r => r.id === call.run_id && r.tier === 1 && r.status === "complete" && r.finished_at)) continue;
    const key = call.run_id ?? "synthetic-summary-only";
    groups.set(key, [...(groups.get(key) ?? []), call]);
  }
  const costs = [...groups.values()].flatMap(group => group.every(c => c.status === "response" && nonnegative(c.input_tokens) && nonnegative(c.output_tokens))
    ? [group.reduce((sum,c) => sum + ((c.input_tokens ?? 0) * input + (c.output_tokens ?? 0) * output) / 1e6,0)] : []);
  return costs.length ? costs.reduce((a,b) => a+b,0)/costs.length : null;
}
const nonnegative = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

/** Configured-rate costs from fully measured completed Tier 2 audits; no narrative usage is stored. */
export function recordedAuditCosts(
  runs: CostRun[],
  encounters: CostEncounter[],
  reviews: CostReview[],
  sessions: CostSession[],
  settings: CostSetting[],
) {
  const result = {
    tier1PerAudit: null as number | null,
    tier2PerAudit: null as number | null,
    tier2AiPerAudit: null as number | null,
    tier2CoderPerAudit: null as number | null,
    measuredAudits: 0,
    eligibleAudits: runs.filter((r) => r.tier === 2 && r.status === "complete" && r.finished_at)
      .length,
  };
  const price = (key: string) => settings.find((row) => row.key === key)?.value;
  const inputPrice = price("cost.token_price_input_per_mtok");
  const outputPrice = price("cost.token_price_output_per_mtok");
  const coderPrice = price("cost.coder_cost_per_minute");
  if (!nonnegative(inputPrice) || !nonnegative(outputPrice) || !nonnegative(coderPrice))
    return result;
  let aiCost = 0,
    coderCost = 0;
  const group = <T>(items: T[], key: (item: T) => string) => {
    const grouped = new Map<string, T[]>();
    for (const item of items) {
      const id = key(item);
      const bucket = grouped.get(id);
      if (bucket) bucket.push(item);
      else grouped.set(id, [item]);
    }
    return grouped;
  };
  const encountersByRun = group(encounters, (e) => e.run_id);
  const reviewsByEncounter = group(reviews, (r) => r.sample_encounter_id);
  const sessionsByEncounter = group(sessions, (s) => s.encounter_id);
  for (const run of runs) {
    if (run.tier !== 2 || run.status !== "complete" || !run.finished_at) continue;
    const sample = encountersByRun.get(run.id) ?? [];
    if (!sample.length) continue;
    let runAi = 0,
      runCoder = 0,
      complete = true;
    for (const encounter of sample) {
      const usage = reviewsByEncounter.get(encounter.id) ?? [];
      const timing = sessionsByEncounter.get(encounter.id) ?? [];
      if (
        encounter.review_status !== "qa_complete" ||
        !usage.length ||
        !timing.length ||
        usage.some((r) => !nonnegative(r.input_tokens) || !nonnegative(r.output_tokens)) ||
        timing.some(
          (s) =>
            !nonnegative(s.active_seconds) ||
            !s.completed_at ||
            !Number.isFinite(Date.parse(s.completed_at)),
        )
      ) {
        complete = false;
        break;
      }
      for (const review of usage) {
        if (nonnegative(review.input_tokens) && nonnegative(review.output_tokens))
          runAi += (review.input_tokens * inputPrice + review.output_tokens * outputPrice) / 1e6;
      }
      for (const session of timing) {
        if (nonnegative(session.active_seconds))
          runCoder += (session.active_seconds / 60) * coderPrice;
      }
    }
    if (!complete || !Number.isFinite(runAi + runCoder)) continue;
    aiCost += runAi;
    coderCost += runCoder;
    result.measuredAudits++;
  }
  if (result.measuredAudits) {
    result.tier2AiPerAudit = aiCost / result.measuredAudits;
    result.tier2CoderPerAudit = coderCost / result.measuredAudits;
    result.tier2PerAudit = (aiCost + coderCost) / result.measuredAudits;
  }
  return result;
}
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
