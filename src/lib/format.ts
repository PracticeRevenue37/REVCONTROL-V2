/** Display helpers. Money is stored as numeric; headlines show rounded dollars, tables show cents (PRD 18.1). */
export const usd = (n: unknown) => "$" + Math.round(Number(n ?? 0)).toLocaleString("en-US");
export const usdCents = (n: unknown) =>
  n === null || n === undefined || n === ""
    ? "-"
    : Number(n).toLocaleString("en-US", { style: "currency", currency: "USD" });
export const pct = (n: unknown, digits = 1) =>
  n === null || n === undefined || n === "" ? "-" : `${Number(n).toFixed(digits)}%`;
export const num = (n: unknown) =>
  n === null || n === undefined ? "-" : Number(n).toLocaleString("en-US");

/** Dates: plain dates (YYYY-MM-DD) are shown as-is without time-zone shifts; timestamps in the org's time zone. */
export function date(v: string | null | undefined) {
  if (!v) return "-";
  const m = v.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return `${m[2]}/${m[3]}/${m[1]}`;
  return new Date(v).toLocaleDateString("en-US");
}
export function dateTime(v: string | null | undefined, timeZone?: string) {
  if (!v) return "-";
  return new Date(v).toLocaleString("en-US", {
    timeZone: timeZone || undefined,
    dateStyle: "medium",
    timeStyle: "short",
  });
}

/** Timestamp formatted in the practice time zone (or UTC) with an explicit time zone label. */
export function dateTimeWithZone(v: string | null | undefined, timeZone?: string | null) {
  if (!v) return "-";
  const at = new Date(v);
  if (Number.isNaN(at.getTime())) return "-";
  const zone = timeZone?.trim() || "UTC";
  const format = (tz: string) =>
    new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZoneName: "short",
    }).format(at);
  try {
    return format(zone);
  } catch {
    return format("UTC");
  }
}

/** Before signing show today's date; afterward show the saved signing date and time. */
export function formatBaaSigningDate(
  signedAt?: string | null,
  timeZone?: string | null,
  now: Date = new Date(),
) {
  if (signedAt) return formatBaaDateTime(signedAt, timeZone);
  const zone = timeZone?.trim() || "UTC";
  const format = (tz: string) =>
    new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      month: "long",
      day: "numeric",
      year: "numeric",
    }).format(now);
  try {
    return format(zone);
  } catch {
    return format("UTC");
  }
}

/** Signed BAA timestamp in the same Month D, YYYY format as the Business Associate date, with explicit time zone and PDF-safe ASCII spaces. */
export function formatBaaDateTime(v: string | null | undefined, timeZone?: string | null) {
  if (!v) return "-";
  const at = new Date(v);
  if (Number.isNaN(at.getTime())) return v;
  const zone = timeZone?.trim() || "UTC";
  const format = (tz: string) =>
    new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      month: "long",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZoneName: "short",
    })
      .format(at)
      .replace(/[\u202f\u00a0]/g, " ")
      .replace(" at ", ", ");
  try {
    return format(zone);
  } catch {
    return format("UTC");
  }
}

export const ENGINE_LABEL: Record<string, string> = {
  denials: "Denials",
  ar: "A/R and collections",
  ncci: "NCCI bundling edits",
  underpayment: "Underpayments",
  em_distribution: "E/M level patterns",
  modifiers: "Modifier use",
  icd10: "ICD-10 and medical necessity",
  hygiene: "Billing hygiene",
  specialty: "Specialty rules",
  exclusion: "Exclusion screening (OIG / SAM)",
  enrollment: "Enrollment and credentialing",
  workflow: "Front-end workflow",
  chart_review: "Chart review",
};
export const BUCKET_LABEL: Record<string, string> = {
  recoverable_denials_usd: "Recoverable denials",
  preventable_future_denials_usd: "Preventable future denials",
  underpayments_usd: "Underpayments",
  aged_ar_at_risk_usd: "Aged A/R at risk",
  em_undercoding_usd: "E/M undercoding (screen)",
  bundling_denials_avoidable_usd: "Bundling denials avoidable",
  undercoding_sample_usd: "Undercoding in the sample",
  undercoding_annual_usd: "Projected annual undercoding",
};
export const RUN_STATUS_LABEL: Record<string, string> = {
  draft: "Draft",
  queued: "Queued",
  running: "Running",
  scoring: "Scoring",
  awaiting_notes: "Waiting for chart notes",
  qa_pending: "In review",
  complete: "Complete",
  failed: "Needs attention",
  cancelled: "Cancelled",
};
export const LEAD_STATUS_LABEL: Record<string, string> = {
  signed_up: "Signed up",
  baa_signed: "BAA signed",
  data_uploaded: "Data uploaded",
  report_delivered: "Report delivered",
  call_booked: "Call booked",
  tier2_requested: "Tier 2 requested",
  tier2_delivered: "Tier 2 delivered",
};
export const REPORT_TYPE_LABEL: Record<string, string> = {
  auto: "Detect automatically",
  payment_detail: "Payment detail",
  "835": "835 remittance (ERA)",
  charge_detail: "Charge detail",
  charge_payment: "Financial analysis (charges + payments)",
  "837P": "837P claims",
  ar_aging: "A/R aging",
  patient_ar: "Patient A/R aging",
  rejection_report: "Rejection report",
  "999": "999 implementation acknowledgement",
  "277CA": "277CA claim acknowledgement",
  denial_report: "Denial report",
  fee_schedule: "Payer fee schedule",
  staff_roster: "Staff roster",
  cpt_frequency: "CPT frequency by provider",
  zip: "ZIP of files",
  chart_note: "Chart note",
};
export const PAYER_TYPE_LABEL: Record<string, string> = {
  medicare: "Medicare",
  medicare_advantage: "Medicare Advantage",
  medicaid: "Medicaid",
  medicaid_mco: "Medicaid MCO",
  commercial: "Commercial",
  workers_comp: "Workers' comp",
  self_pay: "Self-pay",
  other: "Other / unknown",
};
export const titleCase = (s: string) =>
  s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export function isValidEmail(value: string): boolean {
  return EMAIL_RE.test(value.trim());
}
