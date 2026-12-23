import { describe, expect, it } from "vitest";
import { denialInput, denialStatementOmitted, summaryFor, templateNarrative } from "@/backend/fns/run-audit.server";
import type { ReportPayload } from "@/types";

// The narrative is written before the reports row exists. The denial input must come from fields present then.
const V2_SENTENCE =
  "This report does not include denial rates, accounts receivable or collections figures, so we cannot comment on those areas.";

const byPayer = [
  {
    payer: "Synthetic Payer A",
    lines: 200,
    denied_lines: 60,
    denial_rate_lines_pct: 30,
    billed_usd: 5000,
    denied_usd: 900.5,
    denial_rate_dollars_pct: 18,
  },
  {
    payer: "Synthetic Payer B",
    lines: 300,
    denied_lines: 80,
    denial_rate_lines_pct: 26.67,
    billed_usd: 7000,
    denied_usd: 1100,
    denial_rate_dollars_pct: 15.71,
  },
];

const tier1 = (extra: Record<string, unknown>) =>
  ({
    meta: { tier: 1, practice: "Synthetic Practice", period_start: "2026-01-01", period_end: "2026-03-31" },
    headline: { usd: 2033.45, buckets: {}, compliance: {} },
    findings: [],
    kpis: [],
    ...extra,
  }) as unknown as ReportPayload;

const withDenials = () =>
  summaryFor(tier1({ denials: { status: "ok", by_payer: byPayer, top_reasons: [], trend: [] } }));

describe("narrative denial input", () => {
  it("reads denied lines and dollars from denials.by_payer, which exists when the narrative is written", () => {
    const s = withDenials() as unknown as {
      denials: { denied_lines: number; denied_usd: number; by_payer: { payer: string }[] };
    };
    expect(s.denials.denied_lines).toBe(140);
    expect(s.denials.denied_usd).toBe(2000.5);
    expect(s.denials.by_payer.map((r) => r.payer)).toEqual(["Synthetic Payer A", "Synthetic Payer B"]);
  });

  it("leaves denied_claims null when data_reviewed is not yet written, and never invents it", () => {
    const s = withDenials() as unknown as { denials: { denied_claims: number | null } };
    expect(s.denials.denied_claims).toBeNull();
  });

  it("passes the saved denied claims through when data_reviewed is present", () => {
    const s = summaryFor(
      tier1({
        denials: { status: "ok", by_payer: byPayer, top_reasons: [], trend: [] },
        data_reviewed: { claims: 1, lines: 1, billed: 1, paid: 1, denied_claims: 120, fully_denied: 0, partially_denied: 0 },
      }),
    ) as unknown as { denials: { denied_claims: number } };
    expect(s.denials.denied_claims).toBe(120);
  });

  it("is zero and empty, not invented, when the payload has no denial rows", () => {
    expect(denialInput(tier1({}))).toEqual({ denied_claims: null, denied_lines: 0, denied_usd: 0, by_payer: [] });
  });
});

describe("denial post-check", () => {
  it("flags the wording that says the report has no denial data when denials are present", () => {
    expect(denialStatementOmitted(V2_SENTENCE, withDenials())).toBe(true);
  });

  it("does not flag the same wording when the input shows no denials", () => {
    const none = summaryFor(tier1({ denials: { status: "ok", by_payer: [], top_reasons: [], trend: [] } }));
    expect(denialStatementOmitted(V2_SENTENCE, none)).toBe(false);
  });

  it("does not flag wording that gives the denial figures", () => {
    const ok = "Denied lines total 140 across payers, and Synthetic Payer A has the highest denial rate.";
    expect(denialStatementOmitted(ok, withDenials())).toBe(false);
  });

  it("the template fallback states the denial figures and never says they are missing", () => {
    const s = withDenials();
    const t = templateNarrative(s);
    const text = [...t.paragraphs, ...t.next_steps].join(" ");
    expect(text).toContain("140 denied lines");
    expect(denialStatementOmitted(text, s)).toBe(false);
  });
});
