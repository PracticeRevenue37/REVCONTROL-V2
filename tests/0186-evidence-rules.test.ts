import { describe, expect, it } from "vitest";
import { recommendDenialAction, recommendVerifiedDenialAction as recommend } from "@/lib/denial-action";
import { validBaaRoster } from "@/lib/baa-signature";
import { canOpen, canonicalPlanPath } from "@/lib/plans";
import { evaluateAdjustmentFlags, type AdjustmentLogRow } from "@/lib/adjustments-log";
const today = "2026-12-02";
describe("0186 verified denial evidence", () => {
  it.each(["27", "CO-27"])("%s cannot authorize an appeal without active coverage verification", carc => {
    const input = { carc, category: "coding_bundling", appeal_deadline: "2027-01-01", verified_appeal_deadline: "2027-01-01", submission_proof_verified: true, today };
    expect(recommend(input).action).toBe("Needs review");
    expect(recommendDenialAction(input).action).toBe("Needs review");
  });
  it("CO-27 remains coverage review even with an expired deadline", () => {
    expect(recommend({ carc: "27", verified_appeal_deadline: "2026-12-01", today }).action).toBe("Needs review");
    expect(recommendDenialAction({ carc: "27", appeal_deadline: "2026-12-01", today }).action).toBe("Needs review");
  });
  it("unknown deadlines never presume an appeal", () => expect(recommend({ carc: "50", appeal_deadline: "2027-01-01", today }).action).toBe("Needs review"));
  it("verified expired appeal deadline requires adjustment", () => expect(recommend({ carc: "50", verified_appeal_deadline: "2026-12-01", today }).action).toBe("Adjustment required"));
  it("expired filing and verified absent proof requires adjustment", () => expect(recommend({ carc: "29", verified_filing_deadline: "2026-12-01", submission_proof_verified: false, today }).action).toBe("Adjustment required"));
  it("unchecked proof is unknown, not verified absent", () => expect(recommend({ carc: "29", verified_filing_deadline: "2026-12-01", has_timely_filing_proof: false, today }).action).toBe("Needs review"));
  it("timely filing appeal requires positive proof and open verified appeal window", () => expect(recommend({ carc: "29", verified_appeal_deadline: "2027-01-01", submission_proof_verified: true, today }).action).toBe("Appeal"));
  it("coding correction requires the verified window and known proof", () => expect(recommend({ carc: "11", verified_filing_deadline: "2027-01-01", submission_proof_verified: true, today }).action).toBe("Corrected claim"));
  it("coding correction with unknown proof needs review", () => expect(recommend({ carc: "11", verified_filing_deadline: "2027-01-01", today }).action).toBe("Needs review"));
  it("traditional Medicare GA supplies positive waiver evidence", () => expect(recommend({ carc: "96", payer_type: "medicare", modifiers: "GA", today }).action).toBe("Bill patient"));
  it.each(["medicare_advantage", "medicaid", "commercial", "unknown"])("GA does not prove waiver for %s", payer_type => expect(recommend({ carc: "96", payer_type, modifiers: "GA", today }).action).toBe("Needs review"));
  it("contradictory waiver evidence needs review", () => expect(recommend({ carc: "96", payer_type: "medicare", modifiers: "GA", signed_waiver_verified: false, today }).action).toBe("Needs review"));
  it("verified absent waiver requires adjustment", () => expect(recommend({ carc: "96", signed_waiver_verified: false, today }).action).toBe("Adjustment required"));
  it("verified signed waiver permits patient billing", () => expect(recommend({ carc: "96", signed_waiver_verified: true, today }).action).toBe("Bill patient"));
});
describe("0186 roster", () => {
  const person = { first_name: "Anne-Marie", last_name: "O’Connor" };
  it("accepts bounded Unicode names and an explicit empty staff array", () => expect(validBaaRoster({ provider: person, staff: [] })).toBe(true));
  it("accepts all entered staff names", () => expect(validBaaRoster({ provider: person, staff: [{ first_name: "José", last_name: "García" }] })).toBe(true));
  it.each(["", "123", "Jane2", "Jane\n", "A".repeat(101)])("rejects invalid name %j", first_name => expect(validBaaRoster({ provider: { ...person, first_name }, staff: [] })).toBe(false));
  it("rejects more than 200 staff", () => expect(validBaaRoster({ provider: person, staff: Array.from({ length: 201 }, () => person) })).toBe(false));
  it("rejects non-roster extra fields", () => expect(validBaaRoster({ provider: person, staff: [], volume: 450 })).toBe(false));
});
it("both recovery addresses enforce the identical existing plan", () => {
  expect(canonicalPlanPath("/app/claims-recovery")).toBe("/app/recovery");
  expect(canOpen({ role: "practice_owner", plan: "free" }, "/app/claims-recovery")).toBe(false);
  expect(canOpen({ role: "practice_owner", plan: "complete" }, "/app/claims-recovery")).toBe(true);
  expect(canonicalPlanPath("/app/claims")).toBe("/app/claims");
});
const base: AdjustmentLogRow = { remit_id: "synthetic", claim_ref: null, dos: "2026-12-01", check_date: "2026-12-01", payer: "Synthetic", payer_type: "medicare", provider: "Synthetic", cpt: "99213", billed: 100, allowed: 80, paid: 50, contracted_allowed: 80, group_code: "CO", carc: "97", adjustment_amount: 30, appeal_deadline: null, marked_for_reversal: false, reversal_note: null, reversal_updated_at: null };
it("never invents 365/90-day deadlines", () => expect(evaluateAdjustmentFlags({ ...base, posting_date: "2026-12-01" }, today)).toEqual([]));
it("unknown posting date cannot prove an inside-window posting", () => expect(evaluateAdjustmentFlags({ ...base, appeal_deadline: "2027-01-01" }, today)).toEqual([]));
it.each([["PR", "1"], ["OA", "23"], ["CO", "253"]])("%s-%s never gets a wrong-writeoff warning", (group_code, carc) => expect(evaluateAdjustmentFlags({ ...base, group_code, carc, posting_date: "2026-12-01", appeal_deadline: "2027-01-01" }, today)).toEqual([]));
