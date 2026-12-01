export type AdjustmentFlagCode =
  | "inside_window"
  | "co45_over_schedule"
  | "missing_reason_code";

export interface AdjustmentFlag {
  code: AdjustmentFlagCode;
  label: string;
  tone: "amber" | "red";
  detail: string;
}

export interface AdjustmentLogRow {
  remit_id: string;
  claim_ref: string | null;
  dos: string | null;
  check_date: string | null;
  payer: string;
  payer_type: string | null;
  provider: string;
  cpt: string;
  billed: number | null;
  allowed: number | null;
  paid: number | null;
  contracted_allowed: number | null;
  group_code: string | null;
  carc: string | null;
  adjustment_amount: number;
  appeal_deadline: string | null;
  marked_for_reversal: boolean;
  reversal_note: string | null;
  reversal_updated_at: string | null;
}

export interface AdjustmentFilters {
  month?: string;
  payer?: string;
  provider?: string;
  carc?: string;
  flaggedOnly?: boolean;
  today?: string;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

function addDaysIso(isoDate: string, days: number): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d! + days));
  return dt.toISOString().slice(0, 10);
}

function twelveMonthsAgoIso(today: string): string {
  const [y, m, d] = today.split("-").map(Number);
  const dt = new Date(Date.UTC(y! - 1, m! - 1, d!));
  return dt.toISOString().slice(0, 10);
}

export function adjustmentMonthKey(row: Pick<AdjustmentLogRow, "check_date" | "dos">): string {
  const d = (row.check_date || row.dos || "").trim();
  return /^\d{4}-\d{2}/.test(d) ? d.slice(0, 7) : "";
}

export function evaluateAdjustmentFlags(
  row: AdjustmentLogRow,
  today = new Date().toISOString().slice(0, 10),
): AdjustmentFlag[] {
  const flags: AdjustmentFlag[] = [];
  const carc = (row.carc ?? "").trim().toUpperCase();
  const group = (row.group_code ?? "").trim().toUpperCase();
  const amt = Number(row.adjustment_amount ?? 0);
  const isCo45 = group === "CO" && carc === "45";

  // 1. Adjustments with no reason code
  if (Math.abs(amt) > 0.005 && !carc) {
    flags.push({
      code: "missing_reason_code",
      label: "No reason code",
      tone: "red",
      detail: "Adjustment was posted without a CARC reason code.",
    });
  }

  // 2. CO-45 larger than the fee schedule allows (billed - contracted_allowed)
  let co45Over = false;
  if (isCo45 && row.billed != null && row.contracted_allowed != null) {
    const maxContractual = Math.max(0, round2(Number(row.billed) - Number(row.contracted_allowed)));
    if (amt > maxContractual + 0.01) {
      co45Over = true;
      const excess = round2(amt - maxContractual);
      flags.push({
        code: "co45_over_schedule",
        label: "CO-45 exceeds fee schedule",
        tone: "red",
        detail: `CO-45 adjustment ($${amt.toFixed(2)}) exceeds allowed contractual write-off ($${maxContractual.toFixed(2)}) by $${excess.toFixed(2)}.`,
      });
    }
  }

  // 3. Write-offs still inside the filing or appeal window
  if (amt > 0.005 && (!isCo45 || co45Over)) {
    const inAppealWindow =
      !!row.appeal_deadline &&
      /^\d{4}-\d{2}-\d{2}$/.test(row.appeal_deadline) &&
      row.appeal_deadline >= today;
    const filingDays = (row.payer_type ?? "").toLowerCase() === "medicare" ? 365 : 90;
    const filingCutoff = row.dos ? addDaysIso(row.dos, filingDays) : null;
    const inFilingWindow = !!filingCutoff && filingCutoff >= today;
    if (inAppealWindow || inFilingWindow) {
      flags.push({
        code: "inside_window",
        label: "Inside filing/appeal window",
        tone: "amber",
        detail: inAppealWindow
          ? `Written off while still inside the appeal window (deadline ${row.appeal_deadline}).`
          : `Written off while still inside the ${filingDays}-day timely filing window (through ${filingCutoff}).`,
      });
    }
  }

  return flags;
}

export function filterAdjustments(
  rows: readonly AdjustmentLogRow[],
  filters: AdjustmentFilters = {},
): (AdjustmentLogRow & { flags: AdjustmentFlag[] })[] {
  const today = filters.today ?? new Date().toISOString().slice(0, 10);
  const cutoff = twelveMonthsAgoIso(today);
  const out: (AdjustmentLogRow & { flags: AdjustmentFlag[] })[] = [];
  for (const row of rows) {
    const effDate = (row.check_date || row.dos || "").trim().slice(0, 10);
    if (effDate && /^\d{4}-\d{2}-\d{2}$/.test(effDate) && effDate < cutoff) continue;
    if (filters.month && adjustmentMonthKey(row) !== filters.month) continue;
    if (filters.payer && row.payer !== filters.payer) continue;
    if (filters.provider && row.provider !== filters.provider) continue;
    if (filters.carc) {
      const carc = (row.carc ?? "").trim().toUpperCase();
      if (filters.carc === "__missing__") {
        if (carc) continue;
      } else if (carc !== filters.carc.toUpperCase()) {
        continue;
      }
    }
    const flags = evaluateAdjustmentFlags(row, today);
    if (filters.flaggedOnly && flags.length === 0) continue;
    out.push({ ...row, flags });
  }
  return out;
}