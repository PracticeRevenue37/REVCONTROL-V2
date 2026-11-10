import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { chartOutputSchema } from "../src/lib/ai-output";
import {
  resumeMatches,
  summaryNumbersValid,
  twentyMetrics,
  type TwentyExpected,
} from "../tools/tier2-twenty-metrics";

const fixture = JSON.parse(readFileSync("docs/tier2_expected.json", "utf8")) as {
  encounters: TwentyExpected[];
};
it("the supplied twenty notes have 17 E/M and 11 procedure line expectations", () => {
  const m = twentyMetrics(fixture.encounters.map((expected) => ({ expected, review: null })));
  expect(m.em_total).toBe(17);
  expect(m.procedure_total).toBe(11);
  expect(m.failed_cases).toBe(20);
  expect(m.passed).toBe(false);
});
it("wrong procedure units cannot pass even when procedure codes match", () => {
  const expected: TwentyExpected = {
    supported_em: "99213",
    billed_em: "99213",
    billed_lines: [{ cpt: "17110", units: 1 }],
    modifier_25_expected: true,
  };
  const review = chartOutputSchema.parse({
    encounter_id: "synthetic",
    em_review: {
      billed_code: "99213",
      method_used: "time",
      mdm: {
        problems: { level: "low", evidence: "" },
        data: { level: "low", evidence: "" },
        risk: { level: "low", evidence: "" },
        overall: "low",
      },
      time_documented_minutes: 25,
      supported_code: "99213",
      variance: "match",
      confidence: 1,
      rationale: "",
    },
    procedure_review: [
      {
        billed_cpt: "17110",
        supported_cpt: "17110",
        units_billed: 1,
        units_supported: 2,
        variance: "match",
        evidence: "",
        confidence: 1,
        rationale: "",
      },
    ],
    diagnosis_review: [],
    modifier_review: [],
    documentation_gaps: [],
    overall_variance: "match",
    needs_human_attention: false,
  });
  expect(twentyMetrics(Array.from({ length: 20 }, () => ({ expected, review }))).passed).toBe(
    false,
  );
});
it("changed prompt or fixture identity rejects checkpoint reuse", () => {
  expect(resumeMatches({ fixture: "a", prompt: "v1" }, { fixture: "a", prompt: "v1" })).toBe(true);
  expect(resumeMatches({ fixture: "a", prompt: "v1" }, { fixture: "a", prompt: "v2" })).toBe(false);
});
it("summary accepts the supplied 90-day bucket boundary but rejects invented dollars", () => {
  expect(
    summaryNumbersValid({ paragraphs: ["$1,000 total; 20% of A/R over 90 days."], next_steps: [] }),
  ).toBe(true);
  expect(
    summaryNumbersValid({ paragraphs: ["$1,000 total; $1,001 recovered."], next_steps: [] }),
  ).toBe(false);
});
