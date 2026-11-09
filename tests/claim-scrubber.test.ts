import { describe, expect, it } from "vitest";
import {
  filingPoints,
  historicalPoints,
  preventionEligible,
  scoreOracle,
} from "@/lib/claims/scoring";
import { draftSchema } from "@/lib/claims/input";
import type { ClaimFactor } from "@/lib/claims/types";
const factor = (key: string, points: number, category = "rule", line_no = 1): ClaimFactor => ({
  key,
  points,
  category,
  line_no,
  title: key,
  fix: "Verify",
  blocking: category === "rule",
});
describe("Claim scrubber transparent policy", () => {
  it("gives definite rule hits 25 points and caps combined rules at 60", () =>
    expect(scoreOracle([factor("NCCI", 25), factor("MUE", 25), factor("ICD", 25)]).score).toBe(60));
  it("gives conditional hits 10 points", () =>
    expect(scoreOracle([factor("MODIFIER", 10)]).score).toBe(10));
  it("does not double count the same rule instance", () =>
    expect(scoreOracle([factor("MUE", 25), factor("MUE", 25)]).score).toBe(25));
  it("caps overall score at 100", () =>
    expect(
      scoreOracle([
        factor("NCCI", 25),
        factor("MUE", 25),
        factor("ICD", 25),
        factor("HISTORY", 25, "history"),
        factor("AUTH", 25, "authorization"),
        factor("FILING", 30, "filing"),
      ]).score,
    ).toBe(100));
  it("requires 20 matching history lines", () => {
    expect(historicalPoints(19, 19)).toBe(0);
    expect(historicalPoints(10, 20)).toBe(12.5);
  });
  it("uses highest line history once per claim", () =>
    expect(
      scoreOracle([factor("HISTORY", 12.5, "history", 1), factor("HISTORY", 25, "history", 2)])
        .score,
    ).toBe(25));
  it("counts missing required auth once per claim", () =>
    expect(
      scoreOracle([factor("AUTH", 25, "authorization", 1), factor("AUTH", 25, "authorization", 2)])
        .score,
    ).toBe(25));
  it("uses exact filing thresholds", () => {
    expect(filingPoints(74, 100)).toBe(0);
    expect(filingPoints(75, 100)).toBe(10);
    expect(filingPoints(90, 100)).toBe(20);
    expect(filingPoints(100, 100)).toBe(20);
    expect(filingPoints(101, 100)).toBe(30);
  });
  it("clean factors score zero", () => expect(scoreOracle([]).score).toBe(0));
  it("returns deterministic three largest reasons", () =>
    expect(
      scoreOracle([
        factor("Z", 10),
        factor("NCCI", 25),
        factor("AUTH", 25, "authorization"),
        factor("FILING", 30, "filing"),
      ]).top.map((f) => f.key),
    ).toEqual(["FILING", "AUTH", "NCCI"]));
  it("prevention requires corrected submitted fully checked matching history", () => {
    const x = { fixed: true, submitted: true, ready: true, baseline_n: 20, baseline_rate: 0.5 };
    expect(preventionEligible(x)).toBe(0.5);
    for (const k of ["fixed", "submitted", "ready"] as const)
      expect(preventionEligible({ ...x, [k]: false })).toBe(0);
    expect(preventionEligible({ ...x, baseline_n: 19 })).toBe(0);
    expect(preventionEligible({ ...x, baseline_rate: null })).toBe(0);
  });
  it("rejects invalid dates and duplicate line numbers", () => {
    const line = {
      line_no: 1,
      cpt: "99213",
      units: 1,
      modifiers: [],
      icd10: ["J30.9"],
      dos: "2026-10-29",
    };
    const c = {
      claim_number: "SYNTHETIC",
      patient_key: "TEST",
      payer: "TEST",
      rendering_npi: "1234567893",
      dos: "2026-10-29",
      pos: "11",
      lines: [line],
    };
    expect(draftSchema.parse(c).lines[0].icd10).toEqual(["J309"]);
    expect(draftSchema.safeParse({ ...c, dos: "2026-02-30" }).success).toBe(false);
    expect(draftSchema.safeParse({ ...c, lines: [line, line] }).success).toBe(false);
  });
});
