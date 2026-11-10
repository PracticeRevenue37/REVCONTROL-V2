import { expect, it } from "vitest";
import { summaryFor, templateNarrative } from "@/backend/fns/run-audit.server";
import type { ReportPayload } from "@/types";

it("aggregate summary retains stored dollars without mutating the report", () => {
  const payload = {
    meta: { tier: 1, practice: "Synthetic Practice" },
    headline: { usd: 22357.9, buckets: { underpayments_usd: 861.02 }, compliance: {} },
    findings: [{ title: "Synthetic", severity: "medium", dollar_impact: 861.02, fix: "Review" }],
    denials: { by_payer: [{ payer: "Synthetic Payer", denial_rate_lines_pct: 13.73 }] },
    kpis: [{ key: "days_in_ar", value: 45.7 }],
  } as ReportPayload;
  const before = JSON.stringify(payload);
  const summary = summaryFor(payload);
  expect(summary.headline_usd).toBe(22357.9);
  expect(summary.buckets).toEqual({ underpayments_usd: 861.02 });
  expect(summary.kpis).toMatchObject({ days_in_ar: 45.7 });
  expect(templateNarrative(summary).paragraphs.join(" ")).toContain("$22,358");
  expect(JSON.stringify(payload)).toBe(before);
});
