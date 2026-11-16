import { describe, expect, it } from "vitest";
import { chartV5OutputSchema, documentationFlagSchema, eligibleDocumentationFlags, type DocumentationFlag } from "../src/lib/chart-review-v5";
import { chartV5Metrics, type CertificationCase } from "../tools/chart-v5-metrics";

const review = { encounter_id: "synthetic", em_review: { billed_code: "99213", supported_code: "99213", method_used: "time" as const,
  time_documented_minutes: 25, variance: "match" as const, confidence: 1, rationale: "Coding finding",
  mdm: { problems: { level: "none", evidence: "none" }, data: { level: "none", evidence: "none" }, risk: { level: "none", evidence: "none" }, overall: "none" } },
  procedure_review: [], modifier_review: [], diagnosis_review: [], documentation_gaps: [], overall_variance: "match" as const, needs_human_attention: false };
const flag = (category: DocumentationFlag["category"], detail: string): DocumentationFlag => ({ category, detail, evidence: "Synthetic evidence." });
describe("v5 documentation rules", () => {
  it("total time does not require minutes per activity", () => {
    expect(eligibleDocumentationFlags([flag("other", "No minutes per activity documented"), flag("missing signature", "Signature blank")], review, "", ["99213"])).toEqual([flag("missing signature", "Signature blank")]);
  });
  it("time-based E/M does not require MDM elements", () => {
    expect(eligibleDocumentationFlags([flag("missing MDM element", "No data reviewed"), flag("missing time", "Time absent")], review, "", ["99213"])).toEqual([]);
  });
  it("patient status flags require a note/billed-family contradiction", () => {
    const flags = [flag("other", "Patient status contradicts billing")];
    expect(eligibleDocumentationFlags(flags, review, "Established patient", ["99213"])).toEqual([]);
    expect(eligibleDocumentationFlags(flags, review, "Patient status unknown", ["99213"])).toEqual([]);
    expect(eligibleDocumentationFlags(flags, review, "New patient", ["99213"])).toEqual(flags);
  });
  it("does not repeat coding findings as documentation", () => {
    expect(eligibleDocumentationFlags([flag("other", "Coding finding"), flag("other", "Modifier 25 is missing")], review, "", ["99213"])).toEqual([]);
  });
  it("accepts only the six typed categories and rejects legacy strings for v5", () => {
    for (const c of ["missing signature", "missing time", "missing MDM element", "missing modifier support", "missing procedure detail", "other"] as const) expect(documentationFlagSchema.safeParse(flag(c, "Missing fact")).success).toBe(true);
    expect(documentationFlagSchema.safeParse({ category: "unknown", detail: "x", evidence: "x" }).success).toBe(false);
    expect(chartV5OutputSchema.safeParse({ ...review, documentation_gaps: ["legacy gap"] }).success).toBe(false);
  });
});
const cases = (): CertificationCase[] => Array.from({ length: 204 }, (_, i) => ({ case_id: `case-${i}`, score: { em_correct: true, procedures: i < 133 ? [{ correct: true }] : [] }, flags: [] }));
describe("v5 certification gates", () => {
  it("requires E/M at least 90% of 204", () => {
    const old = cases(), next = cases(); next.slice(0, 20).forEach((c) => { c.score.em_correct = false; });
    expect(chartV5Metrics(old, next).gates.em).toBe(true);
    next[20].score.em_correct = false; expect(chartV5Metrics(old, next).gates.em).toBe(false);
  });
  it("requires procedures at least 95% of 133", () => {
    const old = cases(), next = cases(); next.slice(0, 6).forEach((c) => { c.score.procedures[0].correct = false; });
    expect(chartV5Metrics(old, next).gates.procedures).toBe(true);
    next[6].score.procedures[0].correct = false; expect(chartV5Metrics(old, next).gates.procedures).toBe(false);
  });
  it("refuses any formerly correct E/M or procedure becoming wrong", () => {
    const old = cases(), next = cases(); next[0].score.em_correct = false; next[1].score.procedures[0].correct = false;
    expect(chartV5Metrics(old, next).regressions).toEqual(["case-0:E/M", "case-1:procedure 1"]);
    expect(chartV5Metrics(old, next).gates.no_regressions).toBe(false);
  });
  it("partial results cannot certify", () => { expect(chartV5Metrics(cases(), cases().slice(0, 203)).complete).toBe(false); });
});