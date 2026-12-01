import { describe, expect, it } from "vitest";
import { computeWorkflowScore, NEW_WORKFLOW_QUESTIONS } from "@/lib/workflow-questions";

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
});