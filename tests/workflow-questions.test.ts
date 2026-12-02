import { describe, expect, it } from "vitest";
import {
  computeWorkflowScore,
  getWorkflowSelectionRule,
  NEW_WORKFLOW_QUESTIONS,
  normalizeWorkflowAnswers,
  serializeWorkflowAnswers,
  toggleWorkflowOption,
  WORKFLOW_MULTI_SELECT_RULES,
} from "@/lib/workflow-questions";

const LEGACY_10 = [
  { id: "q1_elig_method", options: [{ value: "realtime", label: "Real-time", points: 0 }, { value: "portal", label: "Portal", points: 5 }, { value: "phone", label: "Phone", points: 10 }, { value: "none", label: "None", points: 15 }] },
  { id: "q2_elig_timing", options: [{ value: "every_visit", label: "Every visit", points: 0 }, { value: "first_visit", label: "First", points: 10 }, { value: "on_problem", label: "Problem", points: 15 }] },
  { id: "q3_auth_tracking", options: [{ value: "log", label: "Log", points: 0 }, { value: "chart_notes", label: "Chart", points: 5 }, { value: "none", label: "None", points: 15 }] },
  { id: "q4_auth_owner", options: [{ value: "dedicated", label: "Dedicated", points: 0 }, { value: "front_desk", label: "Shared", points: 5 }, { value: "no_one", label: "None", points: 10 }] },
  { id: "q5_cred_tracking", options: [{ value: "system", label: "System", points: 0 }, { value: "spreadsheet", label: "Sheet", points: 5 }, { value: "none", label: "None", points: 10 }] },
  { id: "q6_new_provider", options: [{ value: "never", label: "Never", points: 0 }, { value: "sometimes", label: "Sometimes", points: 5 }, { value: "often", label: "Often", points: 10 }] },
  { id: "q7_coding_by", options: [{ value: "coder", label: "Coder", points: 0 }, { value: "provider_reviewed", label: "Reviewed", points: 3 }, { value: "provider_only", label: "Provider", points: 8 }] },
  { id: "q8_last_audit", options: [{ value: "12_months", label: "12m", points: 0 }, { value: "1_3_years", label: "1-3y", points: 3 }, { value: "never", label: "Never", points: 7 }] },
  { id: "q9_denial_workflow", options: [{ value: "7_days", label: "7d", points: 0 }, { value: "when_time", label: "Time", points: 5 }, { value: "not_regular", label: "Not reg", points: 5 }] },
  { id: "q10_exclusion_checks", options: [{ value: "monthly", label: "Monthly", points: 0 }, { value: "at_hire", label: "Hire", points: 3 }, { value: "never", label: "Never", points: 5 }] },
];

describe("workflow questions (6 additions, first option best practice, equal weight)", () => {
  it("defines the 6 requested questions with exact wording and best practice first (0 points)", () => {
    expect(NEW_WORKFLOW_QUESTIONS).toHaveLength(6);
    expect(NEW_WORKFLOW_QUESTIONS.map((q) => q.position)).toEqual([11, 12, 13, 14, 15, 16]);
    expect(NEW_WORKFLOW_QUESTIONS.map((q) => q.question)).toEqual([
      "How fast are claim rejections corrected and resubmitted?",
      "Are payments checked against the fee schedule?",
      "Are charges checked against payer guidelines (NCCI, LCD, payer policy) before submission?",
      "How is insurance A/R followed up?",
      "How is patient A/R handled?",
      "Who reviews adjustments and write-offs?",
    ]);
    for (const q of NEW_WORKFLOW_QUESTIONS) {
      expect(q.options[0]?.points).toBe(0);
      expect(q.options[1]?.points).toBe(5);
      expect(q.options[2]?.points).toBe(10);
    }
  });

  it("keeps exact legacy 0-100 score when only the original 10 questions are answered", () => {
    const all16 = [...LEGACY_10, ...NEW_WORKFLOW_QUESTIONS];
    const legacyOnly: Record<string, string> = {
      q1_elig_method: "portal",       // 5
      q2_elig_timing: "first_visit",  // 10
      q3_auth_tracking: "chart_notes",// 5
      q4_auth_owner: "front_desk",    // 5
      q5_cred_tracking: "spreadsheet",// 5
      q6_new_provider: "never",       // 0
      q7_coding_by: "provider_reviewed", // 3
      q8_last_audit: "1_3_years",     // 3
      q9_denial_workflow: "when_time",// 5
      q10_exclusion_checks: "never",  // 5
    };
    // Sum = 46 out of 100
    expect(computeWorkflowScore(all16, legacyOnly)).toBe(46);
  });

  it("scores 0 for all best practices, 100 for all highest risk, and weights new questions equally on 0-100 scale", () => {
    const all16 = [...LEGACY_10, ...NEW_WORKFLOW_QUESTIONS];
    const bestAll = Object.fromEntries(all16.map((q) => [q.id, q.options[0]!.value]));
    const worstAll = Object.fromEntries(all16.map((q) => [q.id, q.options[q.options.length - 1]!.value]));
    expect(computeWorkflowScore(all16, bestAll)).toBe(0);
    expect(computeWorkflowScore(all16, worstAll)).toBe(100);
    // Worst on the 6 new questions (60 pts) and best on the 10 legacy (0 pts) => round(60/160 * 100) = 38
    const worstNewOnly = {
      ...bestAll,
      ...Object.fromEntries(NEW_WORKFLOW_QUESTIONS.map((q) => [q.id, q.options[2]!.value])),
    };
    expect(computeWorkflowScore(all16, worstNewOnly)).toBe(38);
  });

  it("enables multi-select only on Q1, Q3 and Q5 with 'none' exclusive; keeps all other 13 single-select", () => {
    const all16 = [...LEGACY_10, ...NEW_WORKFLOW_QUESTIONS];
    expect(Object.keys(WORKFLOW_MULTI_SELECT_RULES).sort()).toEqual([
      "q1_elig_method",
      "q3_auth_tracking",
      "q5_cred_tracking",
    ]);
    const multiIds = all16.filter((q) => getWorkflowSelectionRule(q).multiSelect).map((q) => q.id);
    expect(multiIds).toEqual(["q1_elig_method", "q3_auth_tracking", "q5_cred_tracking"]);
    for (const id of multiIds) {
      expect(getWorkflowSelectionRule({ id }).exclusiveValues).toEqual(["none"]);
    }
    for (const q of all16.filter((item) => !multiIds.includes(item.id))) {
      expect(getWorkflowSelectionRule(q)).toEqual({ multiSelect: false, exclusiveValues: [] });
    }
  });

  it("toggles Q1/Q3/Q5 multiple methods together and keeps 'none' mutually exclusive", () => {
    const q1 = LEGACY_10[0]!;
    const q2 = LEGACY_10[1]!;

    let sel = toggleWorkflowOption(q1, [], "portal");
    expect(sel).toEqual(["portal"]);
    sel = toggleWorkflowOption(q1, sel, "phone");
    expect(sel).toEqual(["portal", "phone"]);
    sel = toggleWorkflowOption(q1, sel, "realtime");
    expect(sel).toEqual(["realtime", "portal", "phone"]);

    // Selecting "none" clears all other selections
    sel = toggleWorkflowOption(q1, sel, "none");
    expect(sel).toEqual(["none"]);

    // Selecting another option clears "none"
    sel = toggleWorkflowOption(q1, sel, "portal");
    expect(sel).toEqual(["portal"]);

    // Unchecking the last selected option leaves empty selection
    sel = toggleWorkflowOption(q1, sel, "portal");
    expect(sel).toEqual([]);

    // Unchecking "none" leaves empty selection
    expect(toggleWorkflowOption(q1, ["none"], "none")).toEqual([]);

    // Single-select Q2 always replaces selection
    expect(toggleWorkflowOption(q2, ["every_visit"], "first_visit")).toEqual(["first_visit"]);
  });

  it("loads existing scalar saved answers as one selected option and serializes single vs multi cleanly", () => {
    const all16 = [...LEGACY_10, ...NEW_WORKFLOW_QUESTIONS];
    const azSaved: Record<string, string> = {
      q1_elig_method: "portal",
      q2_elig_timing: "first_visit",
      q3_auth_tracking: "chart_notes",
      q4_auth_owner: "front_desk",
      q5_cred_tracking: "spreadsheet",
      q6_new_provider: "sometimes",
      q7_coding_by: "provider_reviewed",
      q8_last_audit: "1_3_years",
      q9_denial_workflow: "when_time",
      q10_exclusion_checks: "at_hire",
      q11_rejection_turnaround: "within_week",
      q12_payment_fee_check: "every_payment",
      q13_charge_guideline_check: "sometimes",
      q14_insurance_ar_followup: "monthly",
      q15_patient_ar_handling: "statements_only",
      q16_adjustment_review: "billing_staff",
    };

    const normalized = normalizeWorkflowAnswers(all16, azSaved);
    for (const q of all16) {
      expect(normalized[q.id]).toEqual([azSaved[q.id]]);
    }
    // Round-tripping unchanged single answers keeps scalar strings
    expect(serializeWorkflowAnswers(all16, normalized)).toEqual(azSaved);

    // Adding multi-select choices serializes only multi-selected questions as arrays
    const withMulti = {
      ...normalized,
      q1_elig_method: ["realtime", "portal", "phone"],
      q3_auth_tracking: ["log", "chart_notes"],
    };
    const serialized = serializeWorkflowAnswers(all16, withMulti);
    expect(serialized["q1_elig_method"]).toEqual(["realtime", "portal", "phone"]);
    expect(serialized["q3_auth_tracking"]).toEqual(["log", "chart_notes"]);
    expect(serialized["q2_elig_timing"]).toBe("first_visit");
  });

  it("scores multi-select by strongest selected option and keeps Az Family Health at 46", () => {
    const all16 = [...LEGACY_10, ...NEW_WORKFLOW_QUESTIONS];
    const azSaved: Record<string, string | string[]> = {
      q1_elig_method: "portal",
      q2_elig_timing: "first_visit",
      q3_auth_tracking: "chart_notes",
      q4_auth_owner: "front_desk",
      q5_cred_tracking: "spreadsheet",
      q6_new_provider: "sometimes",
      q7_coding_by: "provider_reviewed",
      q8_last_audit: "1_3_years",
      q9_denial_workflow: "when_time",
      q10_exclusion_checks: "at_hire",
      q11_rejection_turnaround: "within_week",
      q12_payment_fee_check: "every_payment",
      q13_charge_guideline_check: "sometimes",
      q14_insurance_ar_followup: "monthly",
      q15_patient_ar_handling: "statements_only",
      q16_adjustment_review: "billing_staff",
    };
    // Exact Az Family Health score: 74 / 160 = 46.25 -> 46
    expect(computeWorkflowScore(all16, azSaved)).toBe(46);

    // Adding a weaker option ("phone", 10 pts) alongside "portal" (5 pts) keeps min=5 -> still 46
    expect(computeWorkflowScore(all16, { ...azSaved, q1_elig_method: ["portal", "phone"] })).toBe(46);

    // Adding strongest option ("realtime", 0 pts) lowers Q1 from 5 to 0 -> 69 / 160 = 43.125 -> 43
    expect(
      computeWorkflowScore(all16, { ...azSaved, q1_elig_method: ["realtime", "portal", "phone"] }),
    ).toBe(43);

    // Q3 log (0) + chart_notes (5) -> 0 pts; Q5 system (0) + spreadsheet (5) -> 0 pts -> 64 / 160 = 40
    expect(
      computeWorkflowScore(all16, {
        ...azSaved,
        q3_auth_tracking: ["log", "chart_notes"],
        q5_cred_tracking: ["system", "spreadsheet"],
      }),
    ).toBe(40);

    // Summit Dermatology legacy 10 answers stay identical (17 / 100 = 17)
    const summitLegacy: Record<string, string> = {
      q1_elig_method: "realtime",
      q2_elig_timing: "every_visit",
      q3_auth_tracking: "chart_notes",
      q4_auth_owner: "front_desk",
      q5_cred_tracking: "system",
      q6_new_provider: "never",
      q7_coding_by: "coder",
      q8_last_audit: "never",
      q9_denial_workflow: "7_days",
      q10_exclusion_checks: "monthly",
    };
    expect(computeWorkflowScore(all16, summitLegacy)).toBe(17);
  });
});