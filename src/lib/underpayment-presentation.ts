export const UNDERPAYMENT_NOTE =
  "Variance = expected allowed − actual allowed; Paid is the insurer payment and may exclude patient cost-sharing.";

/** Rename existing values only; retain all other exported fields and source precision. */
export function underpaymentCsvRow(row: Record<string, unknown>): Record<string, unknown> {
  const { paid, allowed, expected, variance, ...other } = row;
  return {
    ...other,
    Paid: paid,
    "Actual allowed": allowed,
    "Expected allowed": expected,
    Variance: variance,
    "Calculation note": UNDERPAYMENT_NOTE,
  };
}

export const underpaymentMoney = (value: number | null | undefined) =>
  value === null || value === undefined || !Number.isFinite(Number(value))
    ? "-"
    : Number(value).toLocaleString("en-US", { style: "currency", currency: "USD" });
