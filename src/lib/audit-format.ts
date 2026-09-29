export const money = (v: unknown) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(Number(v) || 0);
export const moneyRound = (v: unknown) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(Number(v) || 0);
export const fmtDate = (v: unknown) => (v ? new Date(String(v)).toLocaleDateString() : "—");
export const fmtDateTime = (v: unknown) => (v ? new Date(String(v)).toLocaleString() : "—");
export const period = (a: unknown, b: unknown) => `${fmtDate(a)} – ${fmtDate(b)}`;
