// Deterministic Tier 2 rule (not AI): a note is signed only by a provider signature or
// attestation line that carries a name or a date. Runs on the de-identified note text.

const STRONG =
  /\b(?:electronically|digitally)\s+(?:signed|authenticated|attested)\b|\be-?signed\b|\bauthenticated\s+by\b|\battested\s+by\b|\bI\s+(?:hereby\s+)?attest\b|\b(?:provider|physician|clinician|practitioner|author)(?:'s)?\s+(?:e-?)?signature\b|(?:^|\s)\/s\/(?=\s|$)/i;
const WEAK = /\bsigned\s+(?:off\s+)?by\b|\bsignature\s*:|\bsigned\s*:/i;
// Someone other than the provider signing; consent lines only rule out the weak phrases.
const NOT_PROVIDER =
  /\b(?:patient|pt|guardian|parent|witness|representative|responsible\s+party|spouse|caregiver|interpreter)(?:'s|s)?\s+(?:e-?)?(?:signature|signed|initials)\b|\bsigned\s+(?:off\s+)?by\s*:?\s*(?:the\s+)?(?:patient|pt|guardian|parent|witness|representative|responsible\s+party|spouse|caregiver)\b/i;
const CONSENT = /\bconsent(?:ed|s)?\b/i;
const NEGATED =
  /\b(?:not|never)\s+(?:yet\s+)?(?:been\s+)?(?:e-?signed|signed|authenticated|attested)\b|\bunsigned\b|\b(?:awaiting|pending|requires?|needs?|missing)\s+(?:provider\s+|physician\s+)?(?:co-?)?signature\b/i;
// Words that label a signature line but are not a name or a date.
const FILLER = new Set(
  "blank none na tbd pending date time name signature signed sign by on at of the and provider physician clinician practitioner author title credentials timestamp authentication authenticated electronically digitally printed dr md do np pa".split(
    " ",
  ),
);

/** True when the text left on a signature line holds a name or a date, not just blanks or labels. */
function hasNameOrDate(text: string): boolean {
  const t = text.replace(/\[[^\]]*\]/g, " ").replace(/n\/a/gi, " ");
  if (/\b\d{1,4}[/.-]\d{1,2}(?:[/.-]\d{1,4})?\b/.test(t)) return true;
  return (t.match(/[A-Za-z]{2,}/g) ?? []).some((w) => !FILLER.has(w.toLowerCase()));
}

export function providerSignatureFound(note: string): boolean {
  // one segment per line or sentence, so a consent sentence cannot hide a later signature;
  // initials and titles ("S.", "Dr.") do not end a sentence
  const segments = note
    .split(/\r?\n|(?<=[a-z\d\])]{2}[.;])\s+|\s\|\s(?=[A-Za-z ]{3,30}:)/)
    .map((s) => s.trim())
    .filter(Boolean);
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const strong = STRONG.exec(seg);
    const m = strong ?? WEAK.exec(seg);
    if (!m || NEGATED.test(seg) || NOT_PROVIDER.test(seg)) continue;
    if (!strong && CONSENT.test(seg)) continue;
    if (hasNameOrDate(seg.slice(0, m.index) + " " + seg.slice(m.index + m[0].length))) return true;
    // EHR stamps often put the name on the next line; only trusted after an explicit provider phrase
    const next = segments[i + 1];
    if (strong && next && !/:/.test(next) && !NOT_PROVIDER.test(next) && hasNameOrDate(next))
      return true;
  }
  return false;
}
