export type ConnectionStatus =
  "pending_enrollment" | "pending_approval" | "active" | "error" | "disconnected";
export type Connection = {
  id: string;
  org_id: string;
  type: "clearinghouse" | "sftp" | "fhir";
  vendor: string;
  status: ConnectionStatus;
  last_sync_at: string | null;
  last_error: string | null;
  scopes: string[];
  drop_path: string | null;
  created_at: string;
};

export const CONNECTION_STATUS: Record<
  ConnectionStatus,
  [string, "gray" | "blue" | "amber" | "green" | "red"]
> = {
  pending_enrollment: ["Pending enrollment", "amber"],
  pending_approval: ["Pending partner approval", "amber"],
  active: ["Connected", "green"],
  error: ["Needs attention", "red"],
  disconnected: ["Disconnected", "gray"],
};

export const FHIR_VENDORS: Record<string, string> = {
  athenahealth: "athenahealth",
  modmed: "ModMed",
  eclinicalworks: "eClinicalWorks",
};

export const SOURCE_LABEL: Record<string, string> = {
  sftp: "Received via drop folder",
  clearinghouse: "Received via clearinghouse",
  fhir: "Received via EHR",
};

/** Fixed sync error codes shown in plain words. */
export const ERROR_TEXT: Record<string, string> = {
  PENDING_ENROLLMENT: "Pending enrollment with the clearinghouse.",
  ERA_API_NOT_ENABLED: "Pending enrollment with the clearinghouse.",
  PENDING_PARTNER_APPROVAL: "Pending partner approval.",
  VENDOR_NOT_CONFIGURED: "This clearinghouse is not set up on our side yet.",
  UPLOADS_CLOSED: "Files can't be received until uploads open for your practice.",
  BAA_REQUIRED: "Sign the BAA before files can be received.",
  DROP_UNREACHABLE: "We couldn't reach your drop folder.",
  DROP_LIST_FAILED: "We couldn't read your drop folder.",
  DROP_DOWNLOAD_FAILED: "A file in your drop folder couldn't be downloaded.",
  STORE_FAILED: "A received file couldn't be stored.",
  SYNC_FAILED: "The last sync had a problem.",
};

/** Fixed skip reasons; counts only, never file names. */
export const SKIP_REASON: Record<string, string> = {
  NOT_X12: "not 835/837",
  REJECTED: "already received or not accepted",
  OVER_LIMIT: "over the per-sync limit, next sync",
};
export function skippedText(skipped: Record<string, number> | null | undefined): string | null {
  const parts = Object.entries(skipped ?? {})
    .filter(([, n]) => n > 0)
    .map(([k, n]) => `${n} skipped: ${SKIP_REASON[k] ?? "other reason"}`);
  return parts.length ? parts.join(" · ") : null;
}
