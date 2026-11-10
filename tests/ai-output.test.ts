import { describe, expect, it } from "vitest";
import { chartOutputSchema, narrativeOutputSchema, aiFailureCode } from "../src/lib/ai-output";

const valid = {
  encounter_id: "synthetic-encounter",
  em_review: null,
  procedure_review: [],
  diagnosis_review: [],
  modifier_review: [],
  documentation_gaps: [],
  overall_variance: "match",
  needs_human_attention: false,
};
describe("strict AI output boundary", () => {
  it("accepts the existing empty-review DTO", () => {
    expect(chartOutputSchema.safeParse(valid).success).toBe(true);
  });
  it("rejects malformed arrays without throwing during validation", () => {
    expect(chartOutputSchema.safeParse({ ...valid, procedure_review: {} }).success).toBe(false);
  });
  it("rejects model-supplied reserved metadata", () => {
    expect(chartOutputSchema.safeParse({ ...valid, _checks: {} }).success).toBe(false);
  });
  it.each([NaN, Infinity, -0.1, 1.1])("rejects invalid confidence %s", (confidence) => {
    expect(
      chartOutputSchema.safeParse({
        ...valid,
        modifier_review: [
          {
            cpt: "99213",
            modifier: "25",
            supported: true,
            reason: "Synthetic",
            evidence: "Synthetic",
            confidence,
          },
        ],
      }).success,
    ).toBe(false);
  });
  it("does not coerce narrative objects into strings", () => {
    expect(narrativeOutputSchema.safeParse({ paragraphs: [{}], next_steps: [] }).success).toBe(
      false,
    );
  });
  it("rejects extra narrative metadata", () => {
    expect(
      narrativeOutputSchema.safeParse({
        paragraphs: ["Synthetic"],
        next_steps: [],
        model: "injected",
      }).success,
    ).toBe(false);
  });
  it("never exports exception text", () => {
    expect(aiFailureCode(new Error("synthetic-private-provider-body"))).toBe(
      "DEPENDENCY_UNAVAILABLE",
    );
  });
  it("classifies a timeout by type", () => {
    expect(aiFailureCode(new DOMException("synthetic", "TimeoutError"))).toBe("TIMEOUT");
  });
});
