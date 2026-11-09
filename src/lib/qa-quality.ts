export type EvidenceSpan = { start: number; end: number; text: string };
/** Offsets are UTF-16 code units, identical to JavaScript slice. No fuzzy matches. */
export function verifiedSpans(note: string, input: unknown): EvidenceSpan[] {
  if (!Array.isArray(input)) return [];
  return input
    .filter(
      (s): s is EvidenceSpan =>
        !!s &&
        Number.isInteger(s.start) &&
        Number.isInteger(s.end) &&
        s.start >= 0 &&
        s.end > s.start &&
        s.end <= note.length &&
        typeof s.text === "string" &&
        note.slice(s.start, s.end) === s.text,
    )
    .sort((a, b) => a.start - b.start || a.end - b.end)
    .filter((s, i, all) => i === 0 || s.start >= Math.max(...all.slice(0, i).map((p) => p.end)));
}
export function noteSegments(note: string, input: unknown) {
  const spans = verifiedSpans(note, input);
  let at = 0;
  const parts: { text: string; highlight: boolean }[] = [];
  for (const s of spans) {
    if (s.start > at) parts.push({ text: note.slice(at, s.start), highlight: false });
    parts.push({ text: note.slice(s.start, s.end), highlight: true });
    at = s.end;
  }
  if (at < note.length) parts.push({ text: note.slice(at), highlight: false });
  return parts;
}
export function canPromote(
  emOk: number,
  emTotal: number,
  procedureOk: number,
  procedureTotal: number,
  failed: number,
) {
  return (
    emTotal > 0 &&
    procedureTotal > 0 &&
    failed === 0 &&
    emOk >= 0 &&
    emOk <= emTotal &&
    procedureOk >= 0 &&
    procedureOk <= procedureTotal &&
    (emOk * 100) / emTotal >= 90 &&
    (procedureOk * 100) / procedureTotal >= 95
  );
}
export function reasonRequired(decision: string, reason: string) {
  return !["edit", "reject"].includes(decision) || reason.trim().length > 0;
}
export function activeSeconds(elapsedMs: number, visible: boolean) {
  return visible ? Math.max(0, Math.min(60, Math.floor(elapsedMs / 1000))) : 0;
}
