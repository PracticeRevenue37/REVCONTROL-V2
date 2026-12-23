import { describe, expect, it } from "vitest";
import { summaryFor } from "@/backend/fns/run-audit.server";
import type { ReportPayload } from "@/types";

// The narrative input carries the same denial figures the report page shows.
describe("narrative denial input", () => {
  it("passes the saved denied claims and the overview's denied claims by payer", () => {
    const p = {
      meta: {
        tier: 1,
        practice: "Synthetic Practice",
        period_start: "2026-01-01",
        period_end: "2026-03-31",
      },
      headline: { usd: 2033.45, buckets: {}, compliance: {} },
      data_reviewed: { denied_claims: 120 },
      overview_v1: {
        by_payer: [
          {
            payer_name: "Synthetic Payer A",
            denied_claims: 47,
            denied_lines: 60,
            denied_usd: 900.5,
            underpaid_lines: 0,
            underpaid_usd: 0,
          },
          {
            payer_name: "Synthetic Payer B",
            denied_claims: 73,
            denied_lines: 80,
            denied_usd: 1100,
            underpaid_lines: 0,
            underpaid_usd: 0,
          },
        ],
      },
      findings: [],
      kpis: [],
    } as unknown as ReportPayload;
    const s = summaryFor(p) as {
      denials: { denied_claims: number; by_payer: { payer: string; denied_claims: number }[] };
    };
    expect(s.denials.denied_claims).toBe(120);
    expect(s.denials.by_payer.map((r) => r.denied_claims)).toEqual([47, 73]);
    expect(s.denials.by_payer[0].payer).toBe("Synthetic Payer A");
  });

  it("is null, not zero, when the saved figure is missing", () => {
    const p = {
      meta: { tier: 1 },
      headline: {},
      findings: [],
      kpis: [],
    } as unknown as ReportPayload;
    const s = summaryFor(p) as { denials: { denied_claims: number | null; by_payer: unknown[] } };
    expect(s.denials.denied_claims).toBeNull();
    expect(s.denials.by_payer).toEqual([]);
  });
});
