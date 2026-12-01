/** Saved, rules-only report extension; never part of opportunity totals or AI input. */
export const SUPPLEMENTAL_UPLOAD_TYPES = ["999", "277CA", "rejection_report", "patient_ar"] as const;
export const isSupplementalUpload = (type: string | null) =>
  type !== null && (SUPPLEMENTAL_UPLOAD_TYPES as readonly string[]).includes(type);
export const SUPPLEMENTAL_DISABLED_CODE = "SUPPLEMENTAL_DISABLED";
export const SUPPLEMENTAL_DISABLED_MESSAGE = "Not used - feature not enabled";
export const PATIENT_AR_CREDITS_CODE = "PATIENT_AR_CREDITS_EXCLUDED";

export type SupplementalAudit = {
  as_of: string;
  rejections: {
    status: "ok" | "no_data";
    submitted_claims: number;
    rejected_claims: number;
    rejection_rate_pct: number | null;
    average_days_to_fix: number | null;
    open: number;
    open_over_48h: number;
    fixed_over_48h: number;
    timing_unknown: number;
    rejected_transactions: number;
    denominator: string;
    top_reasons: { code: string; reason: string; claims: number }[];
  };
  patient_ar: {
    status: "ok" | "no_data";
    as_of: string | null;
    total: number;
    over_90_pct: number | null;
    over_120_pct: number | null;
    buckets: { bucket: string; balance: number }[];
    top_balances: { rank: number; balance: number; over_90: number; over_120: number }[];
  };
  adjustments: { status: "ok" | "no_data"; records: number };
};

export type AcknowledgementRecord = {
  row: number;
  claim_key: string;
  scope: "claim" | "transaction";
  status: "rejected" | "accepted" | "fixed" | "open";
  code: string;
  reason: string;
  rejected_at: string | null;
  submitted_at: string | null;
  resubmitted_at: string | null;
  accepted_at: string | null;
  resolution_days: number | null;
  payer: string | null;
  payer_id: string | null;
  patient_account: string | null;
  billed: number | null;
};

/** Only fixed categories survive; free-text reasons can contain patient details. */
export function rejectionReason(code: string, text = ""): string {
  const explicit: Record<string, string> = {
    "A6:254": "Provider identification",
    "A7:562": "Provider identification",
    "A7:33": "Eligibility or subscriber information",
    "A7:158": "Eligibility or subscriber information",
    "IK3*NM1*8 / IK4*9*67": "Eligibility or subscriber information",
    "A7:21": "Diagnosis information",
    "IK5*R": "Transaction syntax or implementation error",
  };
  const known = explicit[code.trim().toUpperCase().replace(/\s+/g, " ")];
  if (known) return known;
  const value = text.toLowerCase();
  if (/duplicate/.test(value)) return "Duplicate submission";
  if (/eligib|coverage|subscriber|member id/.test(value)) return "Eligibility or subscriber information";
  if (/provider|npi|taxonomy/.test(value)) return "Provider identification";
  if (/diagnos|icd/.test(value)) return "Diagnosis information";
  if (/procedure|cpt|hcpcs|modifier/.test(value)) return "Procedure or modifier information";
  if (/missing|required|incomplete/.test(value)) return "Missing or invalid claim information";
  if (/syntax|implementation|transaction/.test(value)) return "Transaction syntax or implementation error";
  return "Claim rejected before adjudication";
}

/** 999 reports transaction acceptance, not individual claim acceptance. */
export function parseAcknowledgements(
  segments: string[][],
  component: string,
  type: "999" | "277CA",
): AcknowledgementRecord[] {
  const out: AcknowledgementRecord[] = [];
  const base = (key: string, row: number, scope: "claim" | "transaction"): AcknowledgementRecord => ({
    row, claim_key: key, scope, status: "accepted", code: "", reason: "", rejected_at: null,
    submitted_at: null, resubmitted_at: null, accepted_at: null, resolution_days: null, payer: null, payer_id: null,
    patient_account: null, billed: null,
  });
  let key = "", payer: string | null = null, payerId: string | null = null;
  let claimLoop = false, syntax = "", transaction = "", group = "";
  for (const [i, s] of segments.entries()) {
    const tag = s[0];
    if (tag === "ST") { transaction = s[2] ?? ""; key = ""; syntax = ""; claimLoop = false; }
    if (tag === "AK1") group = s[2] ?? "";
    if (tag === "AK2") { key = `${group}:${s[2] ?? transaction}`; syntax = ""; }
    if (tag === "IK3" || tag === "IK4") syntax = `${tag}-${s[tag === "IK3" ? 4 : 3] ?? "unknown"}`;
    if (type === "999" && (tag === "IK5" || (tag === "AK9" && !key))) {
      const record = base(key || group || transaction, i + 1, "transaction");
      record.status = ["A", "E"].includes(s[1] ?? "") ? "accepted" : "rejected";
      record.code = syntax || `${tag}-${s[1] ?? "unknown"}`;
      record.reason = "Transaction syntax or implementation error";
      if (record.claim_key) out.push(record);
    }
    if (type !== "277CA") continue;
    if (tag === "HL") { claimLoop = ["PT", "22", "23"].includes(s[3] ?? ""); key = ""; }
    if (tag === "NM1" && s[1] === "PR") { payer = s[3] || null; payerId = s[9] || null; }
    if (tag === "TRN" && claimLoop) key = s[2] ?? "";
    if (tag === "STC" && claimLoop && key) {
      const code = (s[1] ?? "").split(component);
      if (!["A0", "A1", "A2", "A3", "A6", "A7", "A8"].includes(code[0] ?? "")) continue;
      const record = base(key, i + 1, "claim");
      record.status = ["A3", "A6", "A7", "A8"].includes(code[0] ?? "") ? "rejected" : "accepted";
      record.code = code.slice(0, 2).join(":");
      record.reason = rejectionReason(record.code);
      const rawDate = s[2] ?? "";
      const at = /^\d{8}$/.test(rawDate) ? `${rawDate.slice(0,4)}-${rawDate.slice(4,6)}-${rawDate.slice(6,8)}` : null;
      record.rejected_at = record.status === "rejected" ? at : null;
      record.accepted_at = record.status === "accepted" ? at : null;
      record.payer = payer; record.payer_id = payerId;
      out.push(record);
    }
  }
  return out;
}