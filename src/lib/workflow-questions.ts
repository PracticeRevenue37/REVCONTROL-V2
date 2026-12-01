export interface WorkflowOption {
  value: string;
  label: string;
  points: number;
}

export interface WorkflowQuestionDef {
  id: string;
  position: number;
  question: string;
  feeds: "workflow" | "credentialing" | "coding" | "compliance";
  options: WorkflowOption[];
}

/** Six management-requested workflow questions (positions 11-16); first option is best practice (0 risk points). */
export const NEW_WORKFLOW_QUESTIONS: readonly WorkflowQuestionDef[] = [
  {
    id: "q11_rejection_turnaround",
    position: 11,
    question: "How fast are claim rejections corrected and resubmitted?",
    feeds: "workflow",
    options: [
      { value: "24_48_hours", label: "Within 24-48 hours", points: 0 },
      { value: "within_week", label: "Within a week", points: 5 },
      { value: "not_tracked", label: "Not tracked", points: 10 },
    ],
  },
  {
    id: "q12_payment_fee_check",
    position: 12,
    question: "Are payments checked against the fee schedule?",
    feeds: "workflow",
    options: [
      { value: "every_payment", label: "Every payment", points: 0 },
      { value: "spot_checks", label: "Spot checks", points: 5 },
      { value: "not_checked", label: "Not checked", points: 10 },
    ],
  },
  {
    id: "q13_charge_guideline_check",
    position: 13,
    question: "Are charges checked against payer guidelines (NCCI, LCD, payer policy) before submission?",
    feeds: "coding",
    options: [
      { value: "scrubber_every_claim", label: "Scrubber on every claim", points: 0 },
      { value: "sometimes", label: "Sometimes", points: 5 },
      { value: "no", label: "No", points: 10 },
    ],
  },
  {
    id: "q14_insurance_ar_followup",
    position: 14,
    question: "How is insurance A/R followed up?",
    feeds: "workflow",
    options: [
      { value: "weekly_by_bucket", label: "Weekly by aging bucket", points: 0 },
      { value: "monthly", label: "Monthly", points: 5 },
      { value: "when_time", label: "When time allows", points: 10 },
    ],
  },
  {
    id: "q15_patient_ar_handling",
    position: 15,
    question: "How is patient A/R handled?",
    feeds: "workflow",
    options: [
      {
        value: "statements_30d_policy",
        label: "Statements every 30 days with a collections policy",
        points: 0,
      },
      { value: "statements_only", label: "Statements only", points: 5 },
      { value: "not_regularly", label: "Not regularly", points: 10 },
    ],
  },
  {
    id: "q16_adjustment_review",
    position: 16,
    question: "Who reviews adjustments and write-offs?",
    feeds: "workflow",
    options: [
      { value: "approval_with_reason", label: "Approval with a reason code", points: 0 },
      { value: "billing_staff", label: "Billing staff decide", points: 5 },
      { value: "no_review", label: "No review", points: 10 },
    ],
  },
] as const;

/**
 * Mirrors SQL workflow_score(p_org): normalizes earned points to 0-100 across answered questions.
 * Preserves exact 0-100 scores for legacy 10-question responses (sum of max = 100) and weights
 * the 6 new questions equally (max 10 each, matching the 10-point average of the original 10).
 */
export function computeWorkflowScore(
  questions: readonly { id: string; options: readonly WorkflowOption[] }[],
  answers: Record<string, string | undefined>,
): number {
  let earned = 0;
  let maxTotal = 0;
  for (const q of questions) {
    const chosen = answers[q.id];
    if (!chosen) continue;
    const opt = q.options.find((o) => o.value === chosen);
    if (!opt) continue;
    earned += opt.points;
    maxTotal += Math.max(0, ...q.options.map((o) => o.points));
  }
  if (maxTotal <= 0) return 0;
  return Math.min(100, Math.round((100 * earned) / maxTotal));
}