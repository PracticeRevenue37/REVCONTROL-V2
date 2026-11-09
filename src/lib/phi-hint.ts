// Warning-only heuristic for free text sent to staff; it never blocks sending.
// shortcut: pattern match only, so it misses some names and may flag harmless text.
const DOB =
  /\b(dob|date of birth|born)\b|\b\d{1,2}[/-]\d{1,2}[/-](19|20)?\d{2}\b|\b(19|20)\d{2}-\d{2}-\d{2}\b/i;
const MEMBER =
  /\b(member|subscriber|policy|insurance|mrn|medicare|medicaid)\s*(id|#|no\.?|number)?\s*[:#]?\s*[A-Z0-9-]{6,}\b|\b[A-Z0-9]{2,}\d{5,}[A-Z0-9]*\b/i;
const NAME =
  /\b([Pp]atient|[Pp]t|Mrs?|Ms|Miss)\.?\s*(name\s*)?[:\-]?\s*[A-Z][a-z]+(\s+[A-Z][a-z]+)?\b|\b[A-Z][a-z]+,\s*[A-Z][a-z]+\b/;

export const looksLikePatientDetails = (text: string) =>
  NAME.test(text) || DOB.test(text) || MEMBER.test(text);
export const PATIENT_DETAILS_WARNING = "Please remove patient details before sending";
