export const CERTIFIED_REVIEWER_LABEL =
  "Reviewed by a Certified RCM Specialist and CPC-certified coder";

export interface ReviewerCertificationFlags {
  certified_rcm_specialist?: boolean | null;
  cpc_certified_coder?: boolean | null;
}

/** Only staff marked by an admin with BOTH certifications qualify for the reviewer label. */
export function hasFullReviewerCertifications(
  flags?: ReviewerCertificationFlags | null,
): boolean {
  return Boolean(flags?.certified_rcm_specialist && flags?.cpc_certified_coder);
}

export function certifiedReviewerText(
  flags?: ReviewerCertificationFlags | null,
): string | null {
  return hasFullReviewerCertifications(flags) ? CERTIFIED_REVIEWER_LABEL : null;
}