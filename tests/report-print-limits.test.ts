import { expect, it } from "vitest";
import { buildRcmReport, type AppealRow } from "@/lib/report-to-rcm";
import { reportWording } from "@/lib/report-wording";
import type { ReportPayload } from "@/types";
import { documentationCover, documentationTitle } from "@/lib/documentation-report";

it("Appendix B selects exactly the top 25 of 755 by variance without mutating the full source", () => {
  const rows: AppealRow[] = Array.from({ length: 755 }, (_, i) => ({
    claim_number: `SYNTH-${i}`,
    variance: i,
    dos: null,
    cpt: null,
    modifiers: null,
    payer: null,
    billed: null,
    allowed: null,
    paid: null,
    expected: null,
    denial_category: null,
    appeal_deadline: null,
  }));
  const original = structuredClone(rows);
  const payload = {
    meta: { practice: "Synthetic Practice", specialty: "Dermatology", tier: 1 },
    headline: {},
    findings: [],
    checks: [],
  } as unknown as ReportPayload;
  const report = buildRcmReport(payload, { underpayments: rows, denials: [] });
  const appendix = report.pages.filter((p) => p.title.startsWith("B."));
  const selected = appendix.flatMap((p) => p.blocks.filter((b) => b.kind === "row"));
  expect(selected).toHaveLength(25);
  expect(selected.map((b) => b.cells?.[0])).toEqual(
    Array.from({ length: 25 }, (_, i) => `SYNTH-${754 - i}`),
  );
  expect(rows).toEqual(original);
});

it("presentation singularization preserves larger counts and formats whole dollar values", () => {
  expect(
    reportWording(
      "on 0 encounters; on 1 encounters; on 2 encounters; on 11 encounters; 1,001 encounters; $1.00",
    ),
  ).toBe(
    "on 0 encounters; on 1 encounter; on 2 encounters; on 11 encounters; 1,001 encounters; $1",
  );
});

const documentation = {
  meta: { practice: "Synthetic Practice", tier: 2 },
  headline: {
    usd: 12914.02,
    label: "Annual projection",
    buckets: { undercoding_annual_usd: 12914.02, undercoding_sample_usd: 173.35 },
    compliance: { high: 3 },
  },
  findings: [],
  tier2: {
    encounters_sampled: 20,
    notes_unavailable: 0,
    accuracy_pct: 86,
    undercoding: { annual_estimate_usd: 12914.02, sample_usd: 173.35 },
  },
} as unknown as ReportPayload;

it("web and PDF cover show the stored Tier 2 projection, not the sample added to it", () => {
  const cover = buildRcmReport(documentation).pages[0];
  const expected = ["$12,914", "86%", "20", "3"];
  expect(documentationCover(documentation).stats.map((stat) => stat.value)).toEqual(expected);
  expect(cover.blocks.filter((block) => block.kind === "stat").map((block) => block.value)).toEqual(
    expected,
  );
});

it("Tier 1 keeps its rounded area total", () => {
  const tier1 = { ...documentation, meta: { ...documentation.meta, tier: 1 as const } };
  expect(buildRcmReport(tier1).pages[0].blocks[0].value).toBe("$13,087");
});

it("Tier 2 omits Tier 1 analyses", () => {
  const sections = buildRcmReport(documentation).pages.map((page) => page.nav);
  expect(
    sections.filter((section) =>
      ["Scorecard", "Benchmarks", "Guidelines", "Appendix", "Compliance"].includes(section),
    ),
  ).toEqual([]);
  expect(sections).toContain("Providers");
});

it("does not infer a coder credential or count unavailable notes as reviewed", () => {
  const p = {
    ...documentation,
    tier2: { ...documentation.tier2, notes_unavailable: 2 },
  } as ReportPayload;
  const cover = documentationCover(p);
  expect(cover.stats[2].value).toBe("18");
  expect(cover.standard).not.toContain("certified");
});

it("only labels the visit procedure-only when supported by encounter evidence", () => {
  expect(documentationTitle("E/M none not supported by the note")).toBe(
    "No separate E/M supported",
  );
  expect(documentationTitle("E/M none not supported by the note", true)).toBe(
    "No separate E/M supported (procedure-only visit)",
  );
});
