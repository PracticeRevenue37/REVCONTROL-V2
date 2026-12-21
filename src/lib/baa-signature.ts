const collapseSpaces = (value: string) => value.trim().replace(/\s+/g, " ");

/** Require at least a first and last name (two word parts containing letters). */
export function hasFirstAndLastName(name: string): boolean {
  return (
    name
      .trim()
      .split(/\s+/)
      .filter((part) => /\p{L}/u.test(part)).length >= 2
  );
}

/** Match the entered name (with or without a /s/ prefix), persisting the signer's spelling in the standard form. */
export function normalizeBaaSignature(signature: string, name: string): string | null {
  const signer = name.trim();
  const signedName = signature.trim().replace(/^\/s\/\s*/i, "");
  return signer &&
    signedName &&
    collapseSpaces(signedName).toLowerCase() === collapseSpaces(signer).toLowerCase()
    ? `/s/ ${signer}`
    : null;
}

function joinList(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
}

/** Build a helper message listing only the fields and steps that are actually missing. */
export function baaMissingMessage(input: {
  read: boolean;
  entity: string;
  address: string;
  npiTin: string;
  name: string;
  title: string;
  signature: string;
  agree: boolean;
}): string | null {
  const npiDigits = input.npiTin.replace(/[\s-]/g, "");
  const fullNameOk = hasFirstAndLastName(input.name);
  const sigOk = fullNameOk && Boolean(normalizeBaaSignature(input.signature, input.name));
  const fields: string[] = [];
  if (!input.entity.trim()) fields.push("Practice legal name");
  if (!/^[0-9]{9,10}$/.test(npiDigits)) fields.push("a 10-digit NPI or 9-digit Tax ID");
  if (!input.address.trim()) fields.push("Practice address");
  if (!fullNameOk) fields.push(input.name.trim() ? "your first and last name" : "Your full name");
  if (!input.title.trim()) fields.push("Title");
  if (!sigOk) fields.push("Signature");

  if (input.read && input.agree && fields.length === 1 && fields[0] === "Signature") {
    return `Type ${input.name.trim()} in the Signature box`;
  }
  const parts: string[] = [];
  if (!input.read) parts.push("scroll to the end of the agreement");
  if (fields.length > 0) parts.push(`enter ${joinList(fields)}`);
  if (!input.agree) parts.push("tick the agreement box");
  if (parts.length === 0) return null;
  const sentence = parts.join("; ");
  return sentence.charAt(0).toUpperCase() + sentence.slice(1);
}

/** Element id of the first unfinished BAA requirement so clicking a disabled I Agree jumps straight to it. */
export function baaFirstMissingTarget(input: {
  read: boolean;
  entity: string;
  address: string;
  npiTin: string;
  name: string;
  title: string;
  signature: string;
  agree: boolean;
}): string | undefined {
  if (!input.read) return "baa-agreement-scroll";
  const npiDigits = input.npiTin.replace(/[\s-]/g, "");
  const fullNameOk = hasFirstAndLastName(input.name);
  const sigOk = fullNameOk && Boolean(normalizeBaaSignature(input.signature, input.name));
  if (!input.entity.trim()) return "baa-entity";
  if (!/^[0-9]{9,10}$/.test(npiDigits)) return "baa-npi-tin";
  if (!input.address.trim()) return "baa-address";
  if (!fullNameOk) return "baa-full-name";
  if (!input.title.trim()) return "baa-title";
  if (!sigOk) return "baa-signature";
  if (!input.agree) return "baa-agree-checkbox";
  return undefined;
}

export interface SimpleBaaInput {
  read: boolean;
  entity: string;
  address: string;
  npiTin: string;
  firstName: string;
  lastName: string;
  agree: boolean;
}

const hasLetters = (s: string) => /\p{L}/u.test(s.trim());

export function baaSimpleMissingMessage(input: SimpleBaaInput): string | null {
  const npiDigits = input.npiTin.replace(/[\s-]/g, "");
  const profileMissing: string[] = [];
  if (!input.entity.trim()) profileMissing.push("Practice legal name");
  if (!/^[0-9]{9,10}$/.test(npiDigits)) profileMissing.push("Group NPI");
  if (!input.address.trim()) profileMissing.push("Practice address");
  const signerMissing: string[] = [];
  if (!hasLetters(input.firstName)) signerMissing.push("First name");
  if (!hasLetters(input.lastName)) signerMissing.push("Last name");

  const parts: string[] = [];
  if (!input.read) parts.push("scroll to the end of the agreement");
  if (profileMissing.length > 0)
    parts.push(`complete ${joinList(profileMissing)} in Practice profile/Locations`);
  if (signerMissing.length > 0) parts.push(`enter your ${joinList(signerMissing)}`);
  if (!input.agree) parts.push("tick the agreement box");
  if (parts.length === 0) return null;
  const sentence = parts.join("; ");
  return sentence.charAt(0).toUpperCase() + sentence.slice(1);
}

export function baaSimpleFirstMissingTarget(input: SimpleBaaInput): string | undefined {
  if (!input.read) return "baa-agreement-scroll";
  if (!hasLetters(input.firstName)) return "baa-first-name";
  if (!hasLetters(input.lastName)) return "baa-last-name";
  if (!input.agree) return "baa-agree-checkbox";
  return undefined;
}

/** Format a practice location into a single-line street address for the BAA form. */
export function formatLocationAddress(loc: {
  address1?: string | null;
  city?: string | null;
  state?: string | null;
  zip?: string | null;
}): string {
  const streetAndCity = [loc.address1?.trim(), loc.city?.trim()].filter(Boolean).join(", ");
  const stateAndZip = [loc.state?.trim(), loc.zip?.trim()].filter(Boolean).join(" ");
  return [streetAndCity, stateAndZip].filter(Boolean).join(", ");
}

const BAA_PARAGRAPH_START =
  /^(?:\d+\.\s|Business Associate:|Covered Entity:|WHEREAS,|NOW, THEREFORE,|If Client is itself|UControl will not Use)/;

/** Unwrap hard PDF line breaks into logical paragraphs while preserving canonical wording. */
export function reflowBaaSection(raw: string): string[] {
  const paragraphs: string[] = [];
  for (const line of raw.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (paragraphs.length === 0 || BAA_PARAGRAPH_START.test(trimmed)) {
      paragraphs.push(trimmed);
    } else {
      const prev = paragraphs[paragraphs.length - 1] ?? "";
      paragraphs[paragraphs.length - 1] = /[–-]$/.test(prev) ? `${prev}${trimmed}` : `${prev} ${trimmed}`;
    }
  }
  return paragraphs;
}

export type BaaRosterName = { first_name: string; last_name: string };
export type BaaSigningRoster = { provider: BaaRosterName; staff: BaaRosterName[] };
/** Matches the immutable server roster contract, without modifying legal agreement text. */
export function validBaaRoster(value: unknown): value is BaaSigningRoster {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const roster = value as Record<string, unknown>;
  if (Object.keys(roster).some(k => !["provider", "staff"].includes(k)) || !Array.isArray(roster.staff) || roster.staff.length > 200) return false;
  if (new TextEncoder().encode(JSON.stringify(value)).length > 65536) return false;
  return [roster.provider, ...roster.staff].every(person => {
    if (!person || typeof person !== "object" || Array.isArray(person)) return false;
    const p = person as Record<string, unknown>;
    return Object.keys(p).every(k => ["first_name", "last_name"].includes(k)) && [p.first_name, p.last_name].every(n => typeof n === "string" && n.trim().length >= 1 && n.trim().length <= 100 && /\p{L}/u.test(n) && !/[\p{N}\p{Cc}]/u.test(n));
  });
}

const rosterNameOk = (n: unknown) => !!n && typeof n === "object" && !Array.isArray(n) && validBaaRoster({ provider: n, staff: [] });
export const BAA_PROVIDER_MESSAGE = "Enter the provider’s first and last name.";
export const BAA_STAFF_MESSAGE = "Enter each staff signer’s first and last name, or tick “This practice has no staff signers”.";
export const BAA_NO_STAFF_WITH_STAFF_MESSAGE = "Remove the staff signers, or untick “This practice has no staff signers”.";
/** One rule for the page and the server: provider required; staff required unless "no staff" is ticked. */
export function baaRosterMessage(value: unknown, noStaff: boolean): string | null {
  const r = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  if (!r || !rosterNameOk(r.provider)) return BAA_PROVIDER_MESSAGE;
  if (!Array.isArray(r.staff)) return BAA_STAFF_MESSAGE;
  if (!r.staff.every(rosterNameOk) || !validBaaRoster(value)) return BAA_STAFF_MESSAGE;
  if (noStaff) return r.staff.length ? BAA_NO_STAFF_WITH_STAFF_MESSAGE : null;
  return r.staff.length ? null : BAA_STAFF_MESSAGE;
}
/** Late-arriving prefill must never refill staff while "no staff" is ticked or after the user typed any. */
export function mergeStaffPrefill(current: BaaRosterName[], prefill: BaaRosterName[], noStaff: boolean): BaaRosterName[] {
  return noStaff || current.length || !prefill.length ? current : prefill;
}
