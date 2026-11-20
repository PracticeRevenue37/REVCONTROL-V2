import { expect, it } from "vitest";
import { codingCheckCounts, reportCoverStats } from "@/lib/documentation-report";
import { buildRcmReport } from "@/lib/report-to-rcm";
import type { ReportPayload } from "@/types";

const p = {
  meta: { tier: 2, practice: "Synthetic Practice", period_start: "2026-01-01", period_end: "2026-11-01", generated_at: "2026-11-20" },
  headline: { usd: 12914.02, label: "Projected annual missed revenue from undercoding (illustrative)", buckets: {}, compliance: {} },
  kpis: [], checks: [], scorecards: [], disclaimer: "Synthetic report",
  findings: Array.from({ length: 8 }, (_, i) => ({ id: String(i), engine: "chart_review", category: "em_level", direction: "undercode", status: "qa_accepted", severity: "low", dollar_impact: 0, title: "Synthetic check" })),
  tier2: { encounters_sampled: 20, notes_unavailable: 0, lines_reviewed: 32, accuracy_pct: 75, undercoding: { sample_usd: 173.35, annual_estimate_usd: 12914.02 } },
} as unknown as ReportPayload;
it("counts 24 correct coding checks out of 32 using the saved check outcomes", () => {
  expect(codingCheckCounts(p)).toEqual({ correct: 24, total: 32 });
});
it("uses the same four cover values in the printable report", () => {
  const print = buildRcmReport(p, { denials: [], underpayments: [] });
  const stats = print.pages[0]?.blocks.filter(b => b.kind === "stat");
  expect(stats?.map(b => b.value)).toEqual(reportCoverStats(p).map(s => s.value));
});