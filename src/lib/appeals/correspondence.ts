import { fillLetter, usDate, type LetterData } from "./letters";

export type Correspondence = {
  practice_address: string;
  practice_phone: string;
  payer_address: string;
  letter_date: string;
  payer: string;
};

export const appealDaysLeft = (days: number | null) => days === null ? "Not stated" : days < 0 ? "Deadline passed" : `${days} ${days === 1 ? "day" : "days"} left`;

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
  const address = (s: unknown) =>
    typeof s === "string" &&
    s.trim().length > 0 &&
    s.length <= 600 &&
    s.split(/\r?\n/).length <= 6 &&
    !controls(s, true) &&
    !/[{}]/.test(s);
  return (
    address(d.practice_address) &&
    address(d.payer_address) &&
    typeof d.practice_phone === "string" &&
    d.practice_phone.length <= 40 &&
    /^[+()\d .x-]+$/.test(d.practice_phone) &&
    (d.practice_phone.match(/\d/g)?.length ?? 0) >= 7 &&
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

/** The envelope comes from verified claim data and confirmed contact details, never saved/AI prose. */
export function practiceLetter(text: string, d: LetterData, c: Correspondence): string {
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
  const details = `Patient: {{PATIENT_NAME}}\nAccount: {{PATIENT_ACCOUNT}}\nClaim number: {{CLAIM_NUMBER}}\nDate of service: {{DOS}}\nProcedure: {{CPT}} {{MODIFIERS}} — units {{UNITS}}\nDiagnosis: {{ICD10}}\nBilled: {{CHARGE}}\nDenied: {{DENIED_AMOUNT}}\nDenial reason: CARC {{CARC}} / RARC {{RARC}}, dated {{DENIAL_DATE}}`;
  return `${d.practice}\n${c.practice_address.trim()}\nPhone: ${c.practice_phone.trim()}\nGroup NPI: ${d.group_npi || "Not on file"}\n\n${usDate(c.letter_date)}\n\n${payerRecipient(d.payer, c.payer_address)}\n\nRe: Request for reconsideration\n${fillLetter(details, d)}\n\n${fillLetter(body, d)}\n\nSincerely,\n\n${d.provider || "Authorized practice representative"}\nNPI: ${d.provider_npi || "Not on file"}\non behalf of ${d.practice}${enclosures.length ? `\n\n${enclosures.join("\n")}` : ""}`;
}
