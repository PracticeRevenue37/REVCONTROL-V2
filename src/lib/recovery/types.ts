export type RecoveryStatus =
  | "identified"
  | "in_progress"
  | "won_awaiting_payment"
  | "recovered"
  | "written_off"
  | "not_pursued"
  | "superseded";

export type RecoverySummary = {
  practice?: string;
  lines: number;
  identified: number;
  recovered: number;
  in_progress_paid: number;
  open: number;
  written_off: number;
  not_pursued: number;
  recovered_lines: number;
  recovered_pct: number | null;
  avg_days: number | null;
  by_month: { month: string; identified: number; recovered: number; open: number }[];
  by_category: {
    engine: string;
    category: string;
    lines: number;
    identified: number;
    recovered: number;
    open: number;
  }[];
  clients?: number;
  clients_with_recoveries?: number;
};

export type LedgerRow = {
  id: string;
  status: RecoveryStatus;
  kind: "denial" | "underpayment" | "other";
  engine: string;
  category: string;
  title: string;
  claim_ref: string | null;
  cpt: string | null;
  payer: string | null;
  identified_amount: number;
  target_amount: number | null;
  recovered_amount: number | null;
  identified_at: string;
  recovered_at: string | null;
  check_number: string | null;
  payment_date: string | null;
  won_amount?: number | null;
  evidence_source: string | null;
  owner: string | null;
  notes: string | null;
  run_id: string | null;
  updated_at: string;
};

export const STATUS_LABEL: Record<RecoveryStatus, string> = {
  identified: "Identified",
  in_progress: "In progress",
  won_awaiting_payment: "Won – awaiting payment",
  recovered: "Recovered",
  written_off: "Written off",
  not_pursued: "Not pursued",
  superseded: "Superseded",
};

/** Allowed manual moves; mirrors recovery_set_status in SQL. */
export const NEXT_STATUS: Record<RecoveryStatus, RecoveryStatus[]> = {
  identified: ["in_progress", "recovered", "written_off", "not_pursued"],
  in_progress: ["identified", "recovered", "written_off", "not_pursued"],
  won_awaiting_payment: ["in_progress", "written_off", "not_pursued"],
  recovered: ["in_progress"],
  written_off: ["in_progress"],
  not_pursued: ["in_progress"],
  superseded: [],
};

/** Active lists and CSV exclude archived assessments; history retains their original amounts. */
export const activeLedgerRows = <T extends { status: RecoveryStatus }>(rows: T[]) =>
  rows.filter((row) => row.status !== "superseded");

/** Status text for a ledger line; a won appeal paid below its won amount reads "Partly recovered $X of $Y". */
export function recoveryStatusText(
  r: Pick<LedgerRow, "status" | "recovered_amount" | "won_amount">,
  money: (n: number) => string,
): string {
  if (
    r.status === "won_awaiting_payment" &&
    r.won_amount &&
    (r.recovered_amount ?? 0) > 0 &&
    (r.recovered_amount ?? 0) < r.won_amount
  )
    return `Partly recovered ${money(r.recovered_amount ?? 0)} of ${money(r.won_amount)}`;
  return STATUS_LABEL[r.status];
}
