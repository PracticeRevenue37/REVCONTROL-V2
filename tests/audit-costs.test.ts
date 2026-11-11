import { describe, expect, it } from "vitest";
import { recordedAuditCosts, type CostReview, type CostSession } from "../src/lib/ai-metrics";

const runs = [{ id: "audit", tier: 2, status: "complete", finished_at: "2026-11-11T10:00:00Z" }];
const encounters = [{ id: "visit", run_id: "audit", review_status: "qa_complete" }];
const reviews: CostReview[] = [
  { sample_encounter_id: "visit", input_tokens: 1_000_000, output_tokens: 100_000 },
];
const sessions: CostSession[] = [
  { encounter_id: "visit", active_seconds: 120, completed_at: "2026-11-11T09:00:00Z" },
];
const prices = [
  { key: "cost.token_price_input_per_mtok", value: 3 },
  { key: "cost.token_price_output_per_mtok", value: 15 },
  { key: "cost.coder_cost_per_minute", value: 0.75 },
];
describe("configured-rate cost per measured audit", () => {
  it("adds input/output token cost and active coder minutes using existing rates", () => {
    expect(recordedAuditCosts(runs, encounters, reviews, sessions, prices)).toEqual({
      tier1PerAudit: null,
      tier2PerAudit: 6,
      tier2AiPerAudit: 4.5,
      tier2CoderPerAudit: 1.5,
      measuredAudits: 1,
      eligibleAudits: 1,
    });
  });
  it("uses the same completed Tier2 run cohort for numerator and denominator", () => {
    const all = [
      ...runs,
      { ...runs[0], id: "tier1", tier: 1 },
      { ...runs[0], id: "failed", status: "failed" },
      { ...runs[0], id: "incomplete" },
    ];
    const result = recordedAuditCosts(
      all,
      encounters,
      [...reviews, { ...reviews[0], sample_encounter_id: "unrelated", input_tokens: 99_000_000 }],
      sessions,
      prices,
    );
    expect(result.tier2PerAudit).toBe(6);
    expect(result.measuredAudits).toBe(1);
    expect(result.eligibleAudits).toBe(2);
  });
  it("divides unrounded totals across all fully measured audits", () => {
    const result = recordedAuditCosts(
      [...runs, { ...runs[0], id: "second" }],
      [...encounters, { ...encounters[0], id: "second-visit", run_id: "second" }],
      [
        ...reviews,
        { ...reviews[0], sample_encounter_id: "second-visit", input_tokens: 1, output_tokens: 1 },
      ],
      [...sessions, { ...sessions[0], encounter_id: "second-visit", active_seconds: 1 }],
      prices,
    );
    expect(result.tier2PerAudit).toBeCloseTo((6 + 0.000018 + 0.0125) / 2, 10);
    expect(result.measuredAudits).toBe(2);
  });
  it("keeps absent narrative usage and empty cohorts unknown", () => {
    const empty = recordedAuditCosts([], [], [], [], prices);
    expect(empty.tier1PerAudit).toBeNull();
    expect(empty.tier2PerAudit).toBeNull();
    expect(empty.measuredAudits).toBe(0);
  });
  it("does not substitute missing or unfinished active time", () => {
    for (const timing of [
      [],
      [{ ...sessions[0], completed_at: null }],
      [{ ...sessions[0], active_seconds: null }],
      [{ ...sessions[0], active_seconds: -1 }],
      [{ ...sessions[0], completed_at: "invalid" }],
    ])
      expect(
        recordedAuditCosts(runs, encounters, reviews, timing, prices).tier2PerAudit,
      ).toBeNull();
  });
  it("requires complete token measurements and completed reviews", () => {
    for (const usage of [
      [],
      [{ ...reviews[0], input_tokens: null }],
      [{ ...reviews[0], output_tokens: -1 }],
    ])
      expect(
        recordedAuditCosts(runs, encounters, usage, sessions, prices).tier2PerAudit,
      ).toBeNull();
    expect(
      recordedAuditCosts(
        runs,
        [{ ...encounters[0], review_status: "ai_done" }],
        reviews,
        sessions,
        prices,
      ).tier2PerAudit,
    ).toBeNull();
  });
  it("does not invent missing or invalid prices", () => {
    for (const settings of [
      [],
      prices.slice(1),
      [{ ...prices[0], value: -1 }, ...prices.slice(1)],
      [{ ...prices[0], value: NaN }, ...prices.slice(1)],
    ])
      expect(
        recordedAuditCosts(runs, encounters, reviews, sessions, settings).tier2PerAudit,
      ).toBeNull();
  });
  it("keeps genuine zero usage and zero rates distinct from missing data", () => {
    expect(
      recordedAuditCosts(
        runs,
        encounters,
        [{ ...reviews[0], input_tokens: 0, output_tokens: 0 }],
        [{ ...sessions[0], active_seconds: 0 }],
        prices,
      ).tier2PerAudit,
    ).toBe(0);
    expect(
      recordedAuditCosts(
        runs,
        encounters,
        reviews,
        sessions,
        prices.map((p) => ({ ...p, value: 0 })),
      ).tier2PerAudit,
    ).toBe(0);
  });
});
