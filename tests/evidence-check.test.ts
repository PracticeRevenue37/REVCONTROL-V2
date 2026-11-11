import { describe, expect, it } from "vitest";
import { evidenceFound } from "@/backend/fns/chart-review.server";

const note = "Chief complaint: rash on arm. Exam: erythematous plaque on left forearm. Plan: start triamcinolone cream.";
describe("evidence check (PRD 9.6)", () => {
  it("fails empty evidence", () => {
    expect(evidenceFound("", note)).toBe(false);
    expect(evidenceFound(null, note)).toBe(false);
  });
  it("accepts a near-exact quote at 90%+", () => expect(evidenceFound("Exam: erythematous plaque on left forarm.", note)).toBe(true));
  it("checks each joined quote separately", () => {
    expect(evidenceFound("Chief complaint: rash on arm. Plan: start triamcinolone cream.", note)).toBe(true);
    expect(evidenceFound("Chief complaint: rash on arm. Plan: start methotrexate injections weekly.", note)).toBe(false);
  });
  it("has no long-quote shortcut", () => {
    const long = "Chief complaint: rash on arm " + "invented words ".repeat(50);
    expect(evidenceFound(long, note)).toBe(false);
  });
});
