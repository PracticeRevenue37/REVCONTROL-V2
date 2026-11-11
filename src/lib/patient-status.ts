// PRD 9.4: patient status comes from the billed E/M family (new wins), never from note wording.
export type PatientStatus = "new" | "established" | "unknown";
export function patientStatus(lines: unknown): PatientStatus {
  const cpts = (Array.isArray(lines) ? lines : []).map((l) => String((l as { cpt?: unknown })?.cpt ?? "").trim());
  if (cpts.some((c) => /^9920[2-5]$/.test(c))) return "new";
  if (cpts.some((c) => /^9921[1-5]$/.test(c))) return "established";
  return "unknown";
}
