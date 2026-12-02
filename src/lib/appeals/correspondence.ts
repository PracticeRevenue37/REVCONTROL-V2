import { fillLetter, usDate, type LetterData } from "./letters";
import { validNpi } from "../npi";

export type Correspondence = {
  practice_address: string;
  practice_phone: string;
  payer_address: string;
  letter_date: string;
  payer: string;
  signer_credentials?: string;
  practice_logo?: string;
  member_id?: string;
  patient_dob?: string;
  signer_npi?: string;
};

/** Format compact ICD-10 codes for correspondence only; stored claim codes stay untouched. */
export const printedDiagnosis = (value: string) => value.replace(/\b([A-Za-z][0-9][A-Za-z0-9])([A-Za-z0-9]{1,4})\b/g, "$1.$2").toUpperCase();

export function mailingAddressValid(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 600 || value.split(/\r?\n/).length > 6 || /[{}\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value)) return false;
  // shortcut: US mailing-address shape only, not deliverability verification.
  return /(?:\b\d+\s+\S+|\bP\.?\s*O\.?\s*Box\s+\d+)/i.test(value) &&
    /[A-Za-z][A-Za-z .'-]+,?\s+(?:AL|AK|AZ|AR|CA|CO|CT|DE|DC|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|PR|VI|GU|AS|MP|AA|AE|AP)\s+\d{5}(?:-\d{4})?\b/i.test(value) &&
    !/\b(?:unknown|not on file|not stated|n\/a|tbd)\b/i.test(value);
}

export const practiceLogoValid = (value: unknown): value is string => typeof value === "string" &&
  value.length <= 1400000 && /^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(value);

export const appealDaysLeft = (days: number | null) => days === null ? "Not stated" : days < 0 ? "Deadline passed" : `${days} ${days === 1 ? "day" : "days"} left`;

// shortcut: validates US/NANP format, not whether a number is assigned or reachable.
export const practicePhoneValid = (value: unknown): value is string => typeof value === "string" && value.length <= 40 &&
  /^(?:\+1[ .-]?)?(?:\([2-9]\d{2}\)|[2-9]\d{2})[ .-]?[2-9]\d{2}[ .-]?\d{4}$/.test(value.trim());

export const signingProviderNpi = (d: LetterData) =>
  /^\d{10}$/.test(d.provider_npi ?? "") && d.provider_npi !== d.group_npi ? d.provider_npi : null;

export function appealLetterWarnings(d: LetterData): string[] {
  return [
    ...(!d.member_id?.trim() ? ["Member ID is not on file."] : []),
    ...(!usDate(d.patient_dob) ? ["Patient date of birth is not on file."] : []),
    ...(!signingProviderNpi(d) ? ["The signing provider’s individual NPI is not on file; the group NPI will not be used in the signature."] : []),
  ];
}

export function printedProcedure(d: LetterData) {
  const modifiers = d.modifiers?.split(/[,\s]+/).filter(Boolean).join("-");
  const units = d.units == null || d.units === "" ? null : Number(d.units);
  return `${d.cpt}${modifiers ? `-${modifiers}` : ""}, ${units === null || !Number.isFinite(units) ? "units not on file" : `${units} ${units === 1 ? "unit" : "units"}`}`;
}

export const printedDenialReason = (d: LetterData) =>
  `${d.carc ? `CARC ${d.carc}${d.carc === "50" ? " - not deemed medically necessary" : ""}` : "Not on file"}${d.rarc && !/^none$/i.test(d.rarc.trim()) ? ` / RARC ${d.rarc}` : ""}`;

export function payerRecipient(payer: string, address: string) {
  const same = (value: string) => value.trim().replace(/^to:\s*/i, "").replace(/[\s/–—-]+/g, " ").toLowerCase();
  const payerKey = same(payer);
  const lines = address.trim().split(/\r?\n/);
  const hasPayer = lines.some((line) => same(line) === payerKey || same(line) === `${payerKey} appeals department`);
  const hasDepartment = lines.some((line) => same(line) === "appeals department" || same(line) === `${payerKey} appeals department`);
  return [...(!hasPayer ? [`To: ${payer}`] : []), ...(!hasDepartment ? ["Appeals Department"] : []), ...lines].join("\n");
}

export function correspondenceValid(v: unknown): v is Correspondence {
  if (!v || typeof v !== "object") return false;
  const d = v as Partial<Correspondence>;
  const controls = (s: string, multiline = false) =>
    [...s].some((c) => {
      const code = c.charCodeAt(0);
      return (
        code === 127 || (code < 32 && !(multiline && (code === 9 || code === 10 || code === 13)))
      );
    });
  return (
    mailingAddressValid(d.practice_address) &&
    mailingAddressValid(d.payer_address) &&
    (d.practice_logo === undefined || practiceLogoValid(d.practice_logo)) &&
    (d.signer_credentials === undefined || (typeof d.signer_credentials === "string" && d.signer_credentials.length <= 80 && !controls(d.signer_credentials) && !/[{}]/.test(d.signer_credentials))) &&
    (d.member_id === undefined || (typeof d.member_id === "string" && d.member_id.trim().length > 0 && d.member_id.length <= 100 && !controls(d.member_id) && !/[{}]/.test(d.member_id))) &&
    (d.patient_dob === undefined || (typeof d.patient_dob === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d.patient_dob) && Number.isFinite(Date.parse(d.patient_dob)) && new Date(d.patient_dob).toISOString().slice(0, 10) === d.patient_dob && d.patient_dob <= new Date().toISOString().slice(0, 10))) &&
    (d.signer_npi === undefined || (typeof d.signer_npi === "string" && /^[12]\d{9}$/.test(d.signer_npi) && validNpi(d.signer_npi))) &&
    practicePhoneValid(d.practice_phone) &&
    typeof d.payer === "string" &&
    d.payer.trim().length > 0 &&
    d.payer.length <= 300 &&
    !controls(d.payer) &&
    !/[{}]/.test(d.payer) &&
    typeof d.letter_date === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(d.letter_date) &&
    Number.isFinite(Date.parse(d.letter_date)) &&
    new Date(d.letter_date).toISOString().slice(0, 10) === d.letter_date
  );
}

/** Ephemeral PDF overrides only: never persist or pass these fields to saved wording. */
export function downloadLetterData(d: LetterData, c: Correspondence): LetterData {
  return { ...d, ...(c.member_id ? { member_id: c.member_id.trim() } : {}), ...(c.patient_dob ? { patient_dob: c.patient_dob } : {}), ...(c.signer_npi ? { provider_npi: c.signer_npi } : {}) };
}

export function downloadIdentityValid(c: Correspondence): boolean {
  return correspondenceValid(c) && !!c.member_id?.trim() && !!c.patient_dob && !!c.signer_npi;
}

/** The envelope comes from verified claim data and confirmed contact details, never saved/AI prose. */
export function practiceLetter(text: string, d: LetterData, c: Correspondence): string {
  d = downloadLetterData(d, c);
  if (!downloadIdentityValid(c) || appealLetterWarnings(d).length) throw new Error("APPEAL_DOWNLOAD_IDENTITY_REQUIRED");
  const start = text.indexOf("To whom it may concern,");
  const end = text.lastIndexOf("Sincerely,");
  if (start < 0 || end <= start) throw new Error("APPEAL_LETTER_LAYOUT_INVALID");
  const body = text.slice(start, end).trim();
  const enclosures = [
    ["authorization record accompanies this appeal", "Authorization record"],
    ["retro-authorization request accompanies this appeal", "Retro-authorization request"],
    ["The enclosed chart notes", "Chart notes"],
    ["The enclosed documentation", "Supporting documentation"],
    ["The enclosed clearinghouse acceptance report", "Clearinghouse acceptance report"],
    ["The requested information is now enclosed", "Requested information"],
  ]
    .filter(([statement]) => body.toLowerCase().includes(statement.toLowerCase()))
    .map(([, document]) => `Enclosure: ${document}`);
  const details = `Patient: {{PATIENT_NAME}}\nAccount: {{PATIENT_ACCOUNT}}\nClaim number: {{CLAIM_NUMBER}}\nDate of service: {{DOS}}\nDiagnosis: {{ICD10}}\nBilled: {{CHARGE}}\nDenied: {{DENIED_AMOUNT}}\nDenial date: {{DENIAL_DATE}}`;
  // Identity fields stay outside saved/AI wording and never gain invented defaults.
  const claimDetails = fillLetter(details, { ...d, icd10: printedDiagnosis(d.icd10 || "") })
    .replace("\nClaim number:", () => `\nMember ID: ${d.member_id?.trim() || "Not on file"}\nPatient date of birth: ${usDate(d.patient_dob) || "Not on file"}\nClaim number:`)
    .replace("\nDiagnosis:", () => `\nProcedure: ${printedProcedure(d)}\nDiagnosis:`)
    + `\nDenial reason: ${printedDenialReason(d)}`;
  const printed = { ...d, icd10: printedDiagnosis(d.icd10 || "") };
  const provider = d.provider?.trim() || "Authorized practice representative";
  const signer = c.signer_credentials?.trim() ? `${provider.replace(/^Dr\.?\s+/i, "")}, ${c.signer_credentials.trim()}` : provider;
  return `${d.practice}\n${c.practice_address.trim()}\nPhone: ${c.practice_phone.trim()}\nGroup NPI: ${d.group_npi || "Not on file"}\n\n${usDate(c.letter_date)}\n\n${payerRecipient(d.payer, c.payer_address)}\n\nRe: Request for reconsideration - Claim ${d.claim_number || "Not on file"}\n${claimDetails}\n\n${fillLetter(body, printed)}\n\nSincerely,\n\n${signer}\nIndividual NPI: ${signingProviderNpi(d) || "Not on file"}\non behalf of ${d.practice}${enclosures.length ? `\n\n${enclosures.join("\n")}` : ""}`;
}
