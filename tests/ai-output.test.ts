import { describe, expect, it } from "vitest";
import {
  chartOutputSchema,
  narrativeOutputSchema,
  aiFailureCode,
  chartOutputWithRepair,
  chartToolRequest,
  chartToolText,
  regressionFailureLimit,
} from "../src/lib/ai-output";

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
  it("forces the v1 tool with a strict schema and no assistant prefill or sampling parameter", () => {
    const request = chartToolRequest("claude-sonnet-4-5", "synthetic", "synthetic");
    expect(request.tool_choice).toEqual({ type: "tool", name: "submit_chart_review" });
    expect(request.tools[0].strict).toBe(true);
    expect(request.messages.map((m) => m.role)).toEqual(["user"]);
    expect(request).not.toHaveProperty("temperature");
  });
  it("uses the supported auto tool choice for v4 and refuses prose", () => {
    expect(chartToolRequest("claude-sonnet-5-5", "synthetic", "synthetic").tool_choice).toEqual({
      type: "auto",
    });
    expect(chartToolText([{ type: "text", text: JSON.stringify(valid) }])).toBe("");
    expect(chartToolText([{ type: "tool_use", name: "submit_chart_review", input: valid }])).toBe(
      JSON.stringify(valid),
    );
  });
  it("continues through 20 failures and stops at 21 of 204", () => {
    expect(regressionFailureLimit(1, 204)).toBe(false);
    expect(regressionFailureLimit(20, 204)).toBe(false);
    expect(regressionFailureLimit(21, 204)).toBe(true);
  });
  it("accepts valid output without a repair call", async () => {
    const calls: boolean[] = [];
    const result = await chartOutputWithRepair(async (repair) => {
      calls.push(repair);
      return JSON.stringify(valid);
    }, valid.encounter_id);
    expect(result).toEqual(valid);
    expect(calls).toEqual([false]);
  });
  it("repairs invalid JSON exactly once", async () => {
    const calls: boolean[] = [];
    const result = await chartOutputWithRepair(async (repair) => {
      calls.push(repair);
      return repair ? JSON.stringify(valid) : "not JSON";
    }, valid.encounter_id);
    expect(result).toEqual(valid);
    expect(calls).toEqual([false, true]);
  });
  it("rejects mismatched encounter identity after one repair", async () => {
    const calls: boolean[] = [];
    await expect(
      chartOutputWithRepair(async (repair) => {
        calls.push(repair);
        return JSON.stringify({ ...valid, encounter_id: "another-encounter" });
      }, valid.encounter_id),
    ).rejects.toThrow("SCHEMA_INVALID");
    expect(calls).toEqual([false, true]);
  });
  it("does not repair transport or disclosure failures", async () => {
    const calls: boolean[] = [];
    await expect(
      chartOutputWithRepair(async (repair) => {
        calls.push(repair);
        throw new Error("DISCLOSURE_BLOCKED");
      }, valid.encounter_id),
    ).rejects.toThrow("DISCLOSURE_BLOCKED");
    expect(calls).toEqual([false]);
  });
  it("classifies an exhausted schema repair as invalid output", async () => {
    let failure: unknown;
    try {
      await chartOutputWithRepair(async () => "not JSON", valid.encounter_id);
    } catch (error) {
      failure = error;
    }
    expect(aiFailureCode(failure)).toBe("SCHEMA_INVALID");
  });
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
