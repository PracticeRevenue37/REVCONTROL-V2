import { expect, it } from "vitest";
import { buildRcmReport, type AppealRow } from "@/lib/report-to-rcm";
import { reportWording } from "@/lib/report-wording";
import type { ReportPayload } from "@/types";

it("Appendix B selects exactly the top 25 of 755 by variance without mutating the full source", () => {
  const rows: AppealRow[] = Array.from({ length: 755 }, (_, i) => ({ claim_number: `SYNTH-${i}`, variance: i, dos: null, cpt: null, modifiers: null, payer: null, billed: null, allowed: null, paid: null, expected: null, denial_category: null, appeal_deadline: null }));
  const original = structuredClone(rows);
  const payload = { meta: { practice: "Synthetic Practice", specialty: "Dermatology", tier: 1 }, headline: {}, findings: [], checks: [] } as unknown as ReportPayload;
  const report = buildRcmReport(payload, { underpayments: rows, denials: [] });
  const appendix = report.pages.filter(p => p.title.startsWith("B."));
  const selected = appendix.flatMap(p => p.blocks.filter(b => b.kind === "row"));
  expect(selected).toHaveLength(25);
  expect(selected.map(b => b.cells?.[0])).toEqual(Array.from({ length: 25 }, (_, i) => `SYNTH-${754 - i}`));
  expect(rows).toEqual(original);
});

it("presentation singularization does not alter larger counts or dollar values", () => {
  expect(reportWording("on 0 encounters; on 1 encounters; on 2 encounters; on 11 encounters; 1,001 encounters; $1.00")).toBe("on 0 encounters; on 1 encounter; on 2 encounters; on 11 encounters; 1,001 encounters; $1.00");
});