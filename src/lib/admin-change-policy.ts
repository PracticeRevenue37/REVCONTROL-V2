export function validateUploadOpening(input: {
  enabled: boolean;
  reason: string;
  baasSigned: boolean;
  legalApproved: boolean;
}) {
  if (!input.enabled) return null;
  if (!input.reason.trim()) return "Enter a written reason.";
  if (!input.baasSigned) return "Confirm that BAAs are signed.";
  if (!input.legalApproved) return "Confirm that legal approval is complete.";
  return null;
}
