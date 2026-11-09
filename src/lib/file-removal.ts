// Shared wording and checks for admin "Remove file and its data". The database repeats every check.
export const SHARED_DATA_MESSAGE = "This file shares data with other files. Removal needs engineering review.";
export const RECEIPT_STORAGE_TEXT = "Removed from REVLENS application storage and database. Provider backups expire under the provider's retention schedule.";

export const REMOVAL_REASONS = [
  { value: "practice_request", label: "Practice request" },
  { value: "wrong_practice", label: "Wrong practice" },
  { value: "duplicate", label: "Duplicate" },
  { value: "other", label: "Other" },
] as const;
export type RemovalReason = (typeof REMOVAL_REASONS)[number]["value"];

export const COUNT_LABELS: Record<string, string> = {
  claims: "Claims", claim_lines: "Claim lines", payments: "Payments", denials: "Denials", findings: "Findings",
  recovery_items: "Recovery items", chart_reviews: "Chart reviews", appeals: "Appeals", linked_reports: "Linked reports", other_rows: "Other rows",
};

/** Mirrors admin_file_removal_request: returns the problem in plain words, or null when the note is fine. */
export function noteProblem(reason: RemovalReason, note: string): string | null {
  const n = note.trim();
  if (reason === "other" && !n) return 'Add a short note for "Other".';
  if (!n) return null;
  if (n.length > 200 || /\d{5,}/.test(n) || n.includes("@") || /\b(dob|mrn|ssn|patient)\b/i.test(n))
    return "Keep the note short and business-only: no names of patients, numbers, dates of birth or email addresses.";
  return null;
}

/** Storage cleanup retry wait in minutes after the given number of attempts (mirrors file_removal_storage_result). */
export const storageRetryMinutes = (attempts: number) => Math.min(60, 2 ** Math.min(attempts, 6));

export type ReceiptData = { receipt_id: string; removed_at: string; completed_at: string; counts: Record<string, number> };

/** Receipt lines: counts and dates only (no file name, fingerprint or patient data). */
export function receiptLines(r: ReceiptData): string[] {
  return [
    "REVLENS — Deletion receipt",
    `Receipt ${r.receipt_id}`,
    `Records removed: ${r.removed_at.slice(0, 10)}`,
    `Storage cleanup finished: ${r.completed_at.slice(0, 10)}`,
    "",
    ...Object.entries(COUNT_LABELS).map(([k, label]) => `${label}: ${Number(r.counts[k] ?? 0)}`),
    "",
    RECEIPT_STORAGE_TEXT,
  ];
}
