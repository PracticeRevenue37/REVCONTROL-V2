/** Accept formatted whole-dollar input without silently rounding or changing the estimate. */
export function parseMonthlyCharges(value: string): number | null {
  const raw = value.replace(/[$,]/g, "");
  if (!/^\d*$/.test(raw)) return null;
  const amount = Number(raw);
  return Number.isSafeInteger(amount) ? amount : null;
}