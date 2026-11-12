/**
 * Appeal letter templates and the number check. Templates hold wording with {{PLACEHOLDERS}} only (no digits);
 * every amount, code, date and claim number comes from claim data and is verified after filling.
 */
export type LetterCategory =
  "medical_necessity" | "bundling_modifier" | "timely_filing" | "missing_info" | "authorization";

export const LETTER_LABELS: Record<LetterCategory, string> = {
  medical_necessity: "Medical necessity",
  bundling_modifier: "Bundling / modifier",
  timely_filing: "Timely filing (proof of submission)",
  missing_info: "Missing information",
  authorization: "Authorization",
};

export type LetterData = {
  practice: string;
  group_npi?: string | null;
  provider?: string | null;
  provider_npi?: string | null;
  payer: string;
  claim_number?: string | null;
  dos?: string | null;
  submitted?: string | null;
  cpt: string;
  modifiers?: string | null;
  icd10?: string | null;
  units?: number | string | null;
  charge?: number | string | null;
  denied_amount?: number | string | null;
  carc?: string | null;
  rarc?: string | null;
  denial_date?: string | null;
  appeal_deadline?: string | null;
  patient_name?: string | null;
  patient_account?: string | null;
};

const HEAD = `{{PRACTICE}}
Group NPI: {{GROUP_NPI}}

To: {{PAYER}} - Appeals Department
Re: Request for reconsideration
Patient: {{PATIENT_NAME}} (account {{PATIENT_ACCOUNT}})
Claim number: {{CLAIM_NUMBER}}
Date of service: {{DOS}}
Procedure: {{CPT}} {{MODIFIERS}} - units {{UNITS}}
Diagnosis: {{ICD10}}
Billed: {{CHARGE}}   Denied: {{DENIED_AMOUNT}}
Denial reason: CARC {{CARC}} / RARC {{RARC}}, dated {{DENIAL_DATE}}

To whom it may concern,

`;
const ON_TIME_SENTENCE = "This appeal is submitted before the appeal deadline of {{APPEAL_DEADLINE}}. ";
export const deadlinePassed = (deadline: string | null | undefined, today = new Date().toISOString().slice(0, 10)) =>
  !!deadline && /^\d{4}-\d{2}-\d{2}$/.test(deadline) && deadline < today;

export function deadlineSafeLetter(text: string, deadline: string | null | undefined, today?: string) {
  if (!deadlinePassed(deadline, today)) return text;
  // Saved/AI-reworded letters may contain a different sentence with the same false claim.
  return text.replace(/[^.!?\n]*submitted before (?:the )?appeal deadline[^.!?\n]*[.!?]?\s*/gi, "");
}

const TAIL = `

We ask that you reprocess this claim and issue payment of {{DENIED_AMOUNT}}. ${ON_TIME_SENTENCE}The supporting documents listed below are enclosed.

Sincerely,

{{PROVIDER}}, NPI {{PROVIDER_NPI}}
on behalf of {{PRACTICE}}`;

export const TEMPLATES: Record<LetterCategory, string> = {
  medical_necessity:
    HEAD +
    `We are writing to appeal the denial of the service above, which was denied as not medically necessary. The enclosed chart notes document the patient's symptoms, clinical findings and the provider's reasoning on the date of service. The diagnosis billed supports the procedure under the payer's published coverage policy, and the service was reasonable and necessary for the patient's condition.` +
    TAIL,
  bundling_modifier:
    HEAD +
    `We are writing to appeal the denial of procedure {{CPT}}, which was treated as bundled into another service on the same date. The enclosed documentation shows this was a separate and distinct service: it was performed for a different problem or at a different site, and the modifier on the claim identifies it correctly under correct coding guidance.` +
    TAIL,
  timely_filing:
    HEAD +
    `We are writing to appeal the denial of this claim for timely filing. Our records show the claim was first submitted on {{SUBMITTED}}, within the payer's filing limit. The enclosed clearinghouse acceptance report is proof of timely submission. We ask that the original submission date be honored.` +
    TAIL,
  missing_info:
    HEAD +
    `We are writing in response to the denial of this claim for missing or incomplete information. The requested information is now enclosed, together with a corrected claim where needed. With these documents the claim is complete and can be processed for payment.` +
    TAIL,
  authorization:
    HEAD +
    `We are writing to appeal the denial of this service for lack of prior authorization. The enclosed records show that authorization was obtained before the date of service, or that the service was urgent and a retro-authorization request is enclosed. We ask that the claim be reprocessed with this authorization on file.` +
    TAIL,
};

export const PLACEHOLDERS = [
  "PRACTICE",
  "GROUP_NPI",
  "PAYER",
  "PATIENT_NAME",
  "PATIENT_ACCOUNT",
  "CLAIM_NUMBER",
  "DOS",
  "CPT",
  "MODIFIERS",
  "UNITS",
  "ICD10",
  "CHARGE",
  "DENIED_AMOUNT",
  "CARC",
  "RARC",
  "DENIAL_DATE",
  "APPEAL_DEADLINE",
  "SUBMITTED",
  "PROVIDER",
  "PROVIDER_NPI",
] as const;
type Ph = (typeof PLACEHOLDERS)[number];

const placeholdersIn = (t: string) =>
  (t.match(/\{\{([A-Z0-9_]+)\}\}/g) ?? []).map((m) => m.slice(2, -2));

export const money = (n: unknown) =>
  n === null || n === undefined || n === ""
    ? ""
    : Number(n).toLocaleString("en-US", { style: "currency", currency: "USD" });
export function usDate(v?: string | null) {
  const m = v ? /^(\d{4})-(\d{2})-(\d{2})/.exec(v) : null;
  return m ? `${m[2]}/${m[3]}/${m[1]}` : "";
}

export function letterValues(d: LetterData): Record<Ph, string> {
  return {
    PRACTICE: d.practice ?? "",
    GROUP_NPI: d.group_npi ?? "",
    PAYER: d.payer ?? "",
    PATIENT_NAME: d.patient_name ?? "",
    PATIENT_ACCOUNT: d.patient_account ?? "",
    CLAIM_NUMBER: d.claim_number ?? "",
    DOS: usDate(d.dos),
    CPT: d.cpt ?? "",
    MODIFIERS: d.modifiers ? `modifier ${d.modifiers}` : "",
    UNITS: d.units == null ? "" : String(Number(d.units)),
    ICD10: d.icd10 ?? "",
    CHARGE: money(d.charge),
    DENIED_AMOUNT: money(d.denied_amount),
    CARC: d.carc ?? "",
    RARC: d.rarc || "none",
    DENIAL_DATE: usDate(d.denial_date) || "not stated",
    APPEAL_DEADLINE: usDate(d.appeal_deadline) || "not stated",
    SUBMITTED: usDate(d.submitted) || "not on file",
    PROVIDER: d.provider ?? "",
    PROVIDER_NPI: d.provider_npi ?? "",
  };
}

/** AI may only rewrite wording: no digits, same placeholders, nothing unknown. Returns an error or null. */
export function checkWording(original: string, candidate: string): string | null {
  if (!candidate || candidate.length < 200 || candidate.length > 8000)
    return "The rewritten letter has the wrong length.";
  if (/[0-9]/.test(candidate.replace(/\{\{[A-Z0-9_]+\}\}/g, "")))
    return "The rewritten letter added a number.";
  const want = new Set(placeholdersIn(original)),
    got = placeholdersIn(candidate);
  if (got.some((p) => !want.has(p))) return "The rewritten letter added an unknown field.";
  for (const p of want)
    if (!got.includes(p))
      return `The rewritten letter dropped the ${p.toLowerCase().replace(/_/g, " ")} field.`;
  return null;
}

export const fillLetter = (text: string, d: LetterData) => {
  const v = letterValues(d);
  return text.replace(/\{\{([A-Z0-9_]+)\}\}/g, (_, k: string) => (k in v ? v[k as Ph] : ""));
};

const numbers = (s: string) => s.match(/\d+(?:,\d{3})*(?:\.\d+)?/g) ?? [];

/**
 * Number check after filling: every number in the letter must come from the data, and every data value used by the
 * template must appear exactly as formatted. Returns a list of problems (empty = letter is exact).
 */
export function verifyLetter(text: string, filled: string, d: LetterData): string[] {
  const v = letterValues(d),
    used = new Set(placeholdersIn(text)) as Set<string>;
  const allowed = new Set(
    Object.entries(v)
      .filter(([k]) => used.has(k))
      .flatMap(([, val]) => numbers(val)),
  );
  const problems: string[] = [];
  for (const n of numbers(filled))
    if (!allowed.has(n)) problems.push(`Number ${n} is not in the claim data.`);
  for (const k of used) {
    const val = v[k as Ph];
    if (val && !filled.includes(val)) problems.push(`${k} does not match the claim data.`);
  }
  return problems;
}
