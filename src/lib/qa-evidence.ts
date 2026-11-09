import { verifiedSpans, type EvidenceSpan } from "./qa-quality";

/** Only unchanged, unique text can cross de-identification; offsets are never reused. */
export function displayedEvidenceSpans(
  deidentifiedNote: string,
  originalNote: string,
  input: unknown,
): EvidenceSpan[] {
  return verifiedSpans(deidentifiedNote, input).flatMap((span) => {
    const start = originalNote.indexOf(span.text);
    if (
      start < 0 ||
      originalNote.indexOf(span.text, start + 1) >= 0 ||
      deidentifiedNote.indexOf(span.text) !== span.start ||
      deidentifiedNote.indexOf(span.text, span.start + 1) >= 0
    )
      return [];
    return [{ start, end: start + span.text.length, text: span.text }];
  });
}
