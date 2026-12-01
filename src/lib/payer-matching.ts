import { STANDARD_PAYERS } from "./data-quality";

export type DbPayerType =
  | "medicare"
  | "medicare_advantage"
  | "medicaid"
  | "medicaid_mco"
  | "commercial"
  | "workers_comp"
  | "self_pay"
  | "other";

export type PayerMatchResult = {
  standardName: string | null;
  confirmed: boolean;
  matchSource: "payer_id" | "alias" | "none";
  payerType: DbPayerType;
  financialClass: string | null;
};

/** X12 835 CLP06 / 837P SBR09 Claim Filing Indicator codes -> display financial class + DB payer_type. */
export const X12_FILING_INDICATOR: Record<string, { financialClass: string; payerType: DbPayerType }> = {
  MA: { financialClass: "Medicare Part A", payerType: "medicare" },
  MB: { financialClass: "Medicare Part B", payerType: "medicare" },
  "16": { financialClass: "Medicare Advantage", payerType: "medicare_advantage" },
  MC: { financialClass: "Medicaid", payerType: "medicaid" },
  BL: { financialClass: "Blue Cross / Blue Shield", payerType: "commercial" },
  CI: { financialClass: "Commercial", payerType: "commercial" },
  HM: { financialClass: "HMO", payerType: "commercial" },
  "12": { financialClass: "PPO", payerType: "commercial" },
  "13": { financialClass: "POS", payerType: "commercial" },
  "14": { financialClass: "EPO", payerType: "commercial" },
  "15": { financialClass: "Indemnity", payerType: "commercial" },
  OF: { financialClass: "Other Federal", payerType: "other" },
  CH: { financialClass: "TRICARE", payerType: "other" },
  WC: { financialClass: "Workers' Compensation", payerType: "workers_comp" },
  "09": { financialClass: "Self-Pay", payerType: "self_pay" },
  VA: { financialClass: "Veterans Affairs", payerType: "other" },
  TV: { financialClass: "Title V", payerType: "other" },
  ZZ: { financialClass: "Other", payerType: "other" },
};

/** Well-known national EDI payer IDs mapped unambiguously to standard payer names. */
export const STANDARD_PAYER_ID_MAP: Record<string, { standardName: string; payerType?: DbPayerType }> = {
  // UnitedHealthcare / Optum / UMR
  "87726": { standardName: "UnitedHealthcare", payerType: "commercial" },
  "39026": { standardName: "UnitedHealthcare", payerType: "commercial" },
  "06111": { standardName: "UnitedHealthcare", payerType: "commercial" },
  // Aetna
  "60054": { standardName: "Aetna", payerType: "commercial" },
  "95340": { standardName: "Aetna", payerType: "commercial" },
  // Cigna
  "62308": { standardName: "Cigna", payerType: "commercial" },
  // Humana
  "61101": { standardName: "Humana", payerType: "commercial" },
  "61102": { standardName: "Humana", payerType: "medicare_advantage" },
  // Blue Cross Blue Shield major plans
  "00590": { standardName: "Blue Cross Blue Shield", payerType: "commercial" },
  "00882": { standardName: "Blue Cross Blue Shield", payerType: "commercial" },
  "00303": { standardName: "Blue Cross Blue Shield", payerType: "commercial" },
  "00803": { standardName: "Blue Cross Blue Shield", payerType: "commercial" },
  "00840": { standardName: "Blue Cross Blue Shield", payerType: "commercial" },
  "47198": { standardName: "Blue Cross Blue Shield", payerType: "commercial" },
  "54763": { standardName: "Blue Cross Blue Shield", payerType: "commercial" },
  "22099": { standardName: "Blue Cross Blue Shield", payerType: "commercial" },
  SB601: { standardName: "Blue Cross Blue Shield", payerType: "commercial" },
  SB803: { standardName: "Blue Cross Blue Shield", payerType: "commercial" },
  // Centene / Ambetter / WellCare / Health Net
  "68069": { standardName: "Centene / Ambetter", payerType: "commercial" },
  "14163": { standardName: "Centene / Ambetter", payerType: "medicare_advantage" },
  // Molina Healthcare
  "20149": { standardName: "Molina Healthcare", payerType: "medicaid_mco" },
  "38336": { standardName: "Molina Healthcare", payerType: "medicaid_mco" },
  "51062": { standardName: "Molina Healthcare", payerType: "medicaid_mco" },
  // TRICARE
  "99726": { standardName: "TRICARE", payerType: "other" },
  SCWI0: { standardName: "TRICARE", payerType: "other" },
  // Medicare Part B MACs
  "00520": { standardName: "Medicare", payerType: "medicare" },
  "00528": { standardName: "Medicare", payerType: "medicare" },
  "01112": { standardName: "Medicare", payerType: "medicare" },
  "01182": { standardName: "Medicare", payerType: "medicare" },
  "02102": { standardName: "Medicare", payerType: "medicare" },
  "04112": { standardName: "Medicare", payerType: "medicare" },
  "04212": { standardName: "Medicare", payerType: "medicare" },
  "04312": { standardName: "Medicare", payerType: "medicare" },
  "04412": { standardName: "Medicare", payerType: "medicare" },
  "05102": { standardName: "Medicare", payerType: "medicare" },
  "06102": { standardName: "Medicare", payerType: "medicare" },
  "06202": { standardName: "Medicare", payerType: "medicare" },
  "07102": { standardName: "Medicare", payerType: "medicare" },
  "08102": { standardName: "Medicare", payerType: "medicare" },
  "09102": { standardName: "Medicare", payerType: "medicare" },
  "10112": { standardName: "Medicare", payerType: "medicare" },
  "11502": { standardName: "Medicare", payerType: "medicare" },
  "12202": { standardName: "Medicare", payerType: "medicare" },
  "12302": { standardName: "Medicare", payerType: "medicare" },
  "12402": { standardName: "Medicare", payerType: "medicare" },
  "12502": { standardName: "Medicare", payerType: "medicare" },
  "13202": { standardName: "Medicare", payerType: "medicare" },
  "13282": { standardName: "Medicare", payerType: "medicare" },
  "13292": { standardName: "Medicare", payerType: "medicare" },
};

/** Known regional/carrier aliases complementing STANDARD_PAYERS for unambiguous name matching. */
const EXTRA_PAYER_ALIASES: { name: string; match: RegExp }[] = [
  {
    name: "Blue Cross Blue Shield",
    match: /\b(empire\s*bcbs|empire\s*blue|horizon\s*bcbs|excellus|wellpoint|independence\s*blue|ibx)\b/i,
  },
  { name: "UnitedHealthcare", match: /\b(oxford\s*health|uhc\s*community|united\s*healthcare)\b/i },
  { name: "Centene / Ambetter", match: /\b(fidelis\s*care)\b/i },
];

export function normalizePayerId(raw: string | null | undefined): string | null {
  const s = (raw ?? "").trim().toUpperCase().replace(/\s+/g, "");
  return s.length >= 2 && s.length <= 40 ? s : null;
}

/** Normalize an X12 filing code (CLP06/SBR09) or spreadsheet Financial Class string. */
export function normalizeFinancialClass(
  raw: string | null | undefined,
): { financialClass: string | null; payerType: DbPayerType | null } {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return { financialClass: null, payerType: null };
  const upper = trimmed.toUpperCase();
  const x12 = X12_FILING_INDICATOR[upper];
  if (x12) return { financialClass: x12.financialClass, payerType: x12.payerType };
  const lower = trimmed.toLowerCase();
  if (/medicare/.test(lower) && /advantage|\bma\b|part\s*c|hmo/.test(lower))
    return { financialClass: trimmed, payerType: "medicare_advantage" };
  if (/medicare/.test(lower)) return { financialClass: trimmed, payerType: "medicare" };
  if (/medicaid/.test(lower) && /mco|managed|plan|hmo/.test(lower))
    return { financialClass: trimmed, payerType: "medicaid_mco" };
  if (/medicaid/.test(lower)) return { financialClass: trimmed, payerType: "medicaid" };
  if (/workers?'?\s*comp|work\s*comp|\bwc\b/.test(lower))
    return { financialClass: trimmed, payerType: "workers_comp" };
  if (/self[\s-]*pay|cash|patient\s*pay|private\s*pay/.test(lower))
    return { financialClass: trimmed, payerType: "self_pay" };
  if (/commercial|bcbs|blue\s*cross|blue\s*shield|\bhmo\b|\bppo\b|\bpos\b|\bepo\b|indemnity/.test(lower))
    return { financialClass: trimmed, payerType: "commercial" };
  if (/tricare|champus|va\b|veteran/.test(lower))
    return { financialClass: trimmed, payerType: "other" };
  return { financialClass: trimmed, payerType: null };
}

export function inferPayerTypeFromName(name: string): DbPayerType {
  const n = (name || "").toLowerCase();
  if (/medicare/.test(n) && /advantage|\bma\b|humana|united|aetna|wellcare|cigna|bcbs|anthem/.test(n))
    return "medicare_advantage";
  if (/medicare/.test(n)) return "medicare";
  if (/medicaid/.test(n) && /mco|managed|caresource|molina|amerigroup|fidelis|healthfirst/.test(n))
    return "medicaid_mco";
  if (/\b(medicaid|medi-cal|masshealth|ahcccs|tenncare)\b/.test(n)) return "medicaid";
  if (/self.?pay|cash|patient\s*(pay|balance|resp)|private pay/.test(n)) return "self_pay";
  if (/workers.?comp|\bwc\b/.test(n)) return "workers_comp";
  if (
    /aetna|cigna|united|uhc|blue|bcbs|anthem|humana|kaiser|oscar|ambetter|commercial|empire|horizon|excellus|oxford|emblem|ghi|molina|centene|wellcare|fidelis|healthfirst/.test(
      n,
    )
  )
    return "commercial";
  return "other";
}

function defaultFinancialClassForType(payerType: DbPayerType): string {
  switch (payerType) {
    case "medicare":
      return "Medicare";
    case "medicare_advantage":
      return "Medicare Advantage";
    case "medicaid":
      return "Medicaid";
    case "medicaid_mco":
      return "Medicaid MCO";
    case "commercial":
      return "Commercial";
    case "workers_comp":
      return "Workers' Compensation";
    case "self_pay":
      return "Self-Pay";
    default:
      return "Other";
  }
}

/**
 * Match a detected payer to a standard payer name:
 * 1. Exact EDI payer ID match -> auto-confirmed.
 * 2. Single unambiguous alias match -> auto-confirmed.
 * 3. No match or multiple ambiguous matches -> unconfirmed ("Please confirm").
 */
export function matchStandardPayer(input: {
  name: string;
  payerIdEdi?: string | null;
  financialClass?: string | null;
}): PayerMatchResult {
  const trimmedName = (input.name || "").trim();
  const normId = normalizePayerId(input.payerIdEdi);
  const fc = normalizeFinancialClass(input.financialClass);
  const nameType = inferPayerTypeFromName(trimmedName);
  const keepMoreSpecificNameType =
    (fc.payerType === "commercial" && (nameType === "medicare_advantage" || nameType === "medicaid_mco")) ||
    (fc.payerType === "medicare" && nameType === "medicare_advantage") ||
    (fc.payerType === "medicaid" && nameType === "medicaid_mco");
  const resolvedType: DbPayerType =
    fc.payerType && fc.payerType !== "other" && !keepMoreSpecificNameType ? fc.payerType : nameType;

  // 1. Exact EDI payer ID match first.
  if (normId && STANDARD_PAYER_ID_MAP[normId]) {
    const hit = STANDARD_PAYER_ID_MAP[normId]!;
    const payerType = fc.payerType ?? (nameType !== "other" ? nameType : hit.payerType ?? "other");
    return {
      standardName: hit.standardName,
      confirmed: true,
      matchSource: "payer_id",
      payerType,
      financialClass: fc.financialClass ?? defaultFinancialClassForType(payerType),
    };
  }

  // 2. Single alias match on known name variants.
  if (trimmedName) {
    const isMa = /medicare\s*advantage|\bma\b/i.test(trimmedName);
    const matchedNames = new Set<string>();
    for (const p of [...STANDARD_PAYERS, ...EXTRA_PAYER_ALIASES]) {
      if (isMa && p.name === "Medicare") continue;
      if (p.match.test(trimmedName)) matchedNames.add(p.name);
    }
    if (matchedNames.size === 1) {
      const [only] = [...matchedNames];
      return {
        standardName: only!,
        confirmed: true,
        matchSource: "alias",
        payerType: resolvedType,
        financialClass: fc.financialClass ?? defaultFinancialClassForType(resolvedType),
      };
    }
  }

  // 3. Unsure or ambiguous -> leave unconfirmed for user review ("Please confirm").
  return {
    standardName: null,
    confirmed: false,
    matchSource: "none",
    payerType: resolvedType,
    financialClass: fc.financialClass ?? (resolvedType !== "other" ? defaultFinancialClassForType(resolvedType) : null),
  };
}