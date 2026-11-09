// Data quality: labels, summary text and payer-name normalisation. Scores come from the
// database function data_quality_report; nothing here changes audit dollar figures.

export type DqIssue = { code: string; count: number };
export type DataQuality = {
  total_lines: number;
  passed_lines: number;
  score: number;
  blocking: boolean;
  blocking_reasons: string[];
  files_missing_columns?: number;
  issues: DqIssue[];
  checked_at?: string;
};

export const ISSUE_LABEL: Record<string, string> = {
  missing_charge: "Billed amount missing",
  future_dos: "Date of service in the future",
  old_dos: "Date of service older than 3 years",
  nonpositive_charge: "Zero or negative charge",
  paid_gt_billed: "Paid more than billed",
  unknown_cpt: "CPT/HCPCS code not in reference tables",
  unknown_icd10: "ICD-10 code not in reference tables",
  duplicate_line: "Duplicate claim line",
  payer_unconfirmed: "Payer name not yet confirmed",
  missing_provider: "Rendering provider not matched",
};

export const BLOCKING_LABEL: Record<string, string> = {
  no_claim_lines: "No claim lines have been uploaded yet.",
  files_missing_columns: "A file is missing required columns — finish its column mapping.",
  missing_charge: "Some claim lines have no billed amount.",
  missing_claims_file: "Upload the required 837P claims or charge detail report.",
  missing_835: "Upload the required 835 remittance or payment detail report.",
  missing_ar_aging: "Upload the required A/R aging report.",
};

/** Share of claim lines that passed every check, rounded down so it never overstates. */
export function passedPct(dq: Pick<DataQuality, "total_lines" | "passed_lines">): number {
  return dq.total_lines > 0 ? Math.floor((100 * dq.passed_lines) / dq.total_lines) : 0;
}

/** e.g. "Based on 1,913 claim lines; 98% passed all checks". */
export function dqSummary(dq: Pick<DataQuality, "total_lines" | "passed_lines">): string {
  const n = dq.total_lines.toLocaleString("en-US");
  return `Based on ${n} claim line${dq.total_lines === 1 ? "" : "s"}; ${passedPct(dq)}% passed all checks`;
}

export function dqBand(score: number): { label: string; tone: "green" | "amber" | "red" } {
  if (score >= 90) return { label: "High", tone: "green" };
  if (score >= 70) return { label: "Fair", tone: "amber" };
  return { label: "Low", tone: "red" };
}

/** Payer confirmation is not a data error: it never counts against the score and is shown
 *  separately as "Payer names to confirm" in the upload center, not among the scored issues. */
export const NOT_SCORED_ISSUES = new Set(["payer_unconfirmed"]);
export const scoredIssues = (dq: DataQuality) =>
  dq.issues.filter((i) => !NOT_SCORED_ISSUES.has(i.code));
/** Top scored issues for display (payer confirmation excluded). */
export const topIssues = (dq: DataQuality, n = 3) =>
  [...scoredIssues(dq)].sort((a, b) => b.count - a.count).slice(0, n);

// ---------- Payer names ----------
export const STANDARD_PAYERS: { name: string; match: RegExp }[] = [
  {
    name: "Medicare",
    match: /\b(medicare|cms|novitas|noridian|palmetto|ngs|wps|first coast|cgs)\b(?!.*advantage)/i,
  },
  { name: "Medicaid", match: /\b(medicaid|medi-cal|masshealth|ahcccs|tenncare)\b/i },
  { name: "UnitedHealthcare", match: /\b(united\s*health|uhc|optum|umr)\b/i },
  { name: "Aetna", match: /\baetna\b/i },
  { name: "Cigna", match: /\bcigna\b/i },
  { name: "Humana", match: /\bhumana\b/i },
  {
    name: "Blue Cross Blue Shield",
    match:
      /\b(bcbs|blue\s*cross|blue\s*shield|anthem|highmark|regence|premera|carefirst|florida blue)\b/i,
  },
  { name: "Kaiser Permanente", match: /\bkaiser\b/i },
  { name: "Centene / Ambetter", match: /\b(centene|ambetter|wellcare|health net)\b/i },
  { name: "Molina Healthcare", match: /\bmolina\b/i },
  { name: "TRICARE", match: /\b(tricare|champus)\b/i },
  { name: "Workers’ compensation", match: /\b(workers'?\s*comp|work\s*comp|wc)\b/i },
  { name: "Self-pay", match: /\b(self[\s-]*pay|patient pay|private pay)\b/i },
];
export const STANDARD_PAYER_NAMES = [...STANDARD_PAYERS.map((p) => p.name), "Other commercial"];

/** Suggest a standard payer for a raw PM-system name; null when no confident match. */
export function suggestPayer(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;
  if (/medicare\s*advantage|\bma\b/i.test(s)) {
    const carrier = STANDARD_PAYERS.find((p) => p.name !== "Medicare" && p.match.test(s));
    return carrier?.name ?? "Other commercial";
  }
  return STANDARD_PAYERS.find((p) => p.match.test(s))?.name ?? null;
}

// ---------- Providers ----------
/** Placeholder NPIs allowed on staging only (mirrors public.is_test_npi). */
export const TEST_NPIS = [
  "0000000000",
  "1111111111",
  "2222222222",
  "3333333333",
  "1234567890",
  "9999999999",
];
export const NPI_DUPLICATE = "This NPI is already added";
