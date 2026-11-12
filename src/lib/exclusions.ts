/** Exclusion list names as admins know them: LEIE is the OIG list. */
export const exclusionListLabel = (source: string) =>
  source === "LEIE" ? "OIG" : source === "SAM" ? "SAM" : source;

export const REVIEW_DECISION_LABEL: Record<string, string> = {
  confirmed: "Confirmed match",
  cleared: "Cleared (different person)",
};

/** Text for the "Are you sure?" step before a match is confirmed. */
export const confirmMatchQuestion = (name: string, source: string) =>
  `Confirm that ${name} is the person on the ${exclusionListLabel(source)} exclusion list?`;

/** Reverse is offered only on a confirmed decision. */
export const canReverseConfirmation = (decision: string | null) => decision === "confirmed";

/** Cancel is offered only on a chart-review (Tier 2) request still waiting for notes. */
export const canCancelTier2 = (run: { tier: number; status: string }) =>
  run.tier === 2 && run.status === "awaiting_notes";

export function reportsReadyForRelease(r: {
  run_id: string;
  still_held: boolean;
  released_runs?: string[];
}) {
  return [...new Set([...(r.still_held ? [] : [r.run_id]), ...(r.released_runs ?? [])])];
}
