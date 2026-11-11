import { describe, expect, it } from "vitest";
import { exactScore, type ExactExpected, type ExactReview } from "../tools/tier2-exact-score";

const expected: ExactExpected = {
  em: { supported_code: null, variance: "unsupported" },
  procedures: [{ billed_cpt: "11102", supported_cpt: "11102", units_supported: 1 }],
  modifier_25: { supported: false }, undercoded_em: false, unsupported_mod25: true,
};
function review(): ExactReview {
  return {
    encounter_id: "synthetic", em_review: {
      billed_code: "99214", supported_code: "", variance: "unsupported", method_used: "mdm",
      mdm: { problems: { level: "", evidence: "" }, data: { level: "", evidence: "" },
        risk: { level: "", evidence: "" }, overall: "" },
      time_documented_minutes: null, confidence: 1, rationale: "",
    }, procedure_review: [{ billed_cpt: "11102", supported_cpt: "11102", units_billed: 1,
      units_supported: 1, variance: "match", evidence: "", confidence: 1, rationale: "" }],
    modifier_review: [{ cpt: "99214", modifier: "25", supported: false, reason: "", evidence: "", confidence: 1 }],
    diagnosis_review: [], documentation_gaps: [], overall_variance: "overcode", needs_human_attention: true,
  };
}
describe("exact-code regression rules", () => {
  it("unstated unit count: 0 or null units correct, any invented count misses", () => {
    const e = { ...expected, procedures: [{ billed_cpt: "11102", supported_cpt: "11102", units_supported: null }] };
    const r = review();
    r.procedure_review[0].units_supported = 0; expect(exactScore(e, r).procedures[0].correct).toBe(true);
    r.procedure_review[0].units_supported = 2; expect(exactScore(e, r).procedures[0].correct).toBe(false);
  });
  it("counts unsupported as correct null E/M and positive overcode", () => {
    const s = exactScore(expected, review());
    expect(s.em_correct).toBe(true);
    expect(s.expected_flags.overcoded_em).toBe(true);
    expect(s.returned_flags?.overcoded_em).toBe(true);
  });
  it("requires the exact supported E/M code", () => {
    expect(exactScore({ ...expected, em: { supported_code: "99213", variance: "overcode" } }, review()).em_correct).toBe(false);
  });
  it("fails a supported-unit mismatch even when CPT matches", () => {
    const r = review(); r.procedure_review[0].units_supported = 2;
    expect(exactScore(expected, r).procedures[0].correct).toBe(false);
  });
  it("fails modifier support disagreement", () => {
    const r = review(); r.modifier_review[0].supported = true;
    expect(exactScore(expected, r).modifier_correct).toBe(false);
  });
  it("missing review fails all applicable agreements without inventing flag predictions", () => {
    const s = exactScore(expected, null);
    expect(s.em_correct).toBe(false); expect(s.procedures[0].correct).toBe(false);
    expect(s.modifier_correct).toBe(false); expect(s.returned_flags).toBe(null);
  });
  it("does not reuse a returned repeated CPT line", () => {
    expect(exactScore({ ...expected, procedures: [...expected.procedures, ...expected.procedures] }, review())
      .procedures.map((p) => p.correct)).toEqual([true, false]);
  });
});