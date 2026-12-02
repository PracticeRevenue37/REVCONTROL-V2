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
  multi_select?: boolean;
  exclusive_values?: readonly string[];
}

export type WorkflowAnswerValue = string | readonly string[];
export type WorkflowAnswersMap = Record<string, WorkflowAnswerValue | undefined>;

export interface WorkflowSelectionRule {
  multiSelect: boolean;
  exclusiveValues: readonly string[];
}

/**
 * Questions where several methods are routinely used together; "none" options stay exclusive.
 * Used as fallback until questionnaire_questions carries multi_select / exclusive_values columns.
 */
export const WORKFLOW_MULTI_SELECT_RULES: Readonly<Record<string, readonly string[]>> = {
  q1_elig_method: ["none"],
  q3_auth_tracking: ["none"],
  q5_cred_tracking: ["none"],
};

export function getWorkflowSelectionRule(q: {
  id: string;
  multi_select?: boolean | null;
  exclusive_values?: readonly string[] | null;
}): WorkflowSelectionRule {
  if (typeof q.multi_select === "boolean") {
    return {
      multiSelect: q.multi_select,
      exclusiveValues: q.multi_select
        ? (q.exclusive_values ?? WORKFLOW_MULTI_SELECT_RULES[q.id] ?? [])
        : [],
    };
  }
  const fallback = WORKFLOW_MULTI_SELECT_RULES[q.id];
  return fallback
    ? { multiSelect: true, exclusiveValues: fallback }
    : { multiSelect: false, exclusiveValues: [] };
}

/** Normalizes a saved scalar string or string array into valid, deduplicated option values in display order. */
export function normalizeAnswerList(
  q: {
    id: string;
    options: readonly WorkflowOption[];
    multi_select?: boolean | null;
    exclusive_values?: readonly string[] | null;
  },
  raw: WorkflowAnswerValue | null | undefined,
): string[] {
  const candidates =
    typeof raw === "string"
      ? [raw]
      : Array.isArray(raw)
        ? raw.filter((v): v is string => typeof v === "string")
        : [];
  if (candidates.length === 0) return [];
  const picked = new Set(candidates);
  const ordered = q.options.map((o) => o.value).filter((v) => picked.has(v));
  if (ordered.length === 0) return [];
  const rule = getWorkflowSelectionRule(q);
  if (!rule.multiSelect) return [ordered[0]!];
  return ordered;
}

export function normalizeWorkflowAnswers(
  questions: readonly {
    id: string;
    options: readonly WorkflowOption[];
    multi_select?: boolean | null;
    exclusive_values?: readonly string[] | null;
  }[],
  rawAnswers: WorkflowAnswersMap | null | undefined,
): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const q of questions) {
    out[q.id] = normalizeAnswerList(q, rawAnswers?.[q.id]);
  }
  return out;
}

/** Toggles one option, enforcing single-select or exclusive-"none" clearing on multi-select questions. */
export function toggleWorkflowOption(
  q: {
    id: string;
    options: readonly WorkflowOption[];
    multi_select?: boolean | null;
    exclusive_values?: readonly string[] | null;
  },
  current: readonly string[],
  value: string,
): string[] {
  const rule = getWorkflowSelectionRule(q);
  if (!rule.multiSelect) return [value];
  const isExclusive = rule.exclusiveValues.includes(value);
  if (isExclusive) {
    return current.includes(value) ? [] : [value];
  }
  const withoutExclusive = current.filter((v) => !rule.exclusiveValues.includes(v));
  const next = withoutExclusive.includes(value)
    ? withoutExclusive.filter((v) => v !== value)
    : [...withoutExclusive, value];
  const set = new Set(next);
  return q.options.map((o) => o.value).filter((v) => set.has(v));
}

/** Serializes single selections as a scalar string (backward-compatible) and multi selections as a string array. */
export function serializeWorkflowAnswers(
  questions: readonly {
    id: string;
    options: readonly WorkflowOption[];
    multi_select?: boolean | null;
    exclusive_values?: readonly string[] | null;
  }[],
  selectedMap: Record<string, readonly string[] | undefined>,
): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
  for (const q of questions) {
    const vals = normalizeAnswerList(q, selectedMap[q.id]);
    if (vals.length === 1) out[q.id] = vals[0]!;
    else if (vals.length > 1) out[q.id] = vals;
  }
  return out;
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
 * Multi-select questions score by the strongest selected option (lowest risk points), so existing
 * single answers and legacy 10-question responses keep exact scores.
 */
export function computeWorkflowScore(
  questions: readonly {
    id: string;
    options: readonly WorkflowOption[];
    multi_select?: boolean | null;
    exclusive_values?: readonly string[] | null;
  }[],
  answers: WorkflowAnswersMap,
): number {
  let earned = 0;
  let maxTotal = 0;
  for (const q of questions) {
    const chosen = normalizeAnswerList(q, answers[q.id]);
    if (chosen.length === 0) continue;
    const pts = chosen
      .map((val) => q.options.find((o) => o.value === val)?.points)
      .filter((p): p is number => typeof p === "number");
    if (pts.length === 0) continue;
    earned += Math.min(...pts);
    maxTotal += Math.max(0, ...q.options.map((o) => o.points));
  }
  if (maxTotal <= 0) return 0;
  return Math.min(100, Math.round((100 * earned) / maxTotal));
}