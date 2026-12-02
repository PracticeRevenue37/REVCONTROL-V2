import { LETTER_LABELS, type LetterCategory } from "./letters";

const STATUS_LABELS: Record<string, string> = {
  not_started: "Not started",
  draft: "Draft",
  sent: "Sent",
  pending: "Pending",
  won: "Won",
  partly_won: "Partly won",
  lost: "Lost",
};

/** Readable category text for one denial, matching the Appeals screen. */
export function appealCategoryLabel(category: string | null, letter: string | null, carc?: string | null): string {
  const code = (carc ?? "").trim().toUpperCase().replace(/^(?:CO|PR|OA|PI)[-\s]*/, "");
  if (code === "11") return "Diagnosis / coding";
  if (code === "4") return "Modifier";
  if (code === "27" || category === "eligibility") return "Eligibility / coverage";
  if (category === "noncovered") return "Non-covered";
  if (category === "duplicate") return "Duplicate";
  if (category === "cob") return "COB / other coverage";
  if (letter && letter in LETTER_LABELS) return LETTER_LABELS[letter as LetterCategory];
  return (category ?? "other").replace(/_/g, " ");
}

export const appealPayerLabel = (payer: string) => payer.replace(/\bcigna\b/gi, "CIGNA");

/** Turns one appeal_status_export row into readable CSV values. */
export function appealExportRow(r: Record<string, unknown>): Record<string, unknown> {
  const letter = (r.letter as string | null) ?? null;
  return {
    ...r,
    ...(typeof r['payer'] === "string" ? { payer: appealPayerLabel(r['payer']) } : {}),
    category: appealCategoryLabel((r.category as string | null) ?? null, letter, (r.carc as string | null) ?? null),
    letter:
      letter && letter in LETTER_LABELS
        ? LETTER_LABELS[letter as LetterCategory]
        : "No letter (not appealable)",
    status: STATUS_LABELS[String(r.status)] ?? String(r.status),
  };
}
