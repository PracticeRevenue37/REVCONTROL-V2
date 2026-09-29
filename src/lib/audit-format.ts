export const money = (v: unknown) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(Number(v) || 0);
export const moneyRound = (v: unknown) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(Number(v) || 0);
export const fmtDate = (v: unknown) => {
  if (!v) return "—";
  const s = String(v);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).toLocaleDateString();
  return new Date(s).toLocaleDateString();
};
export const fmtDateTime = (v: unknown) => (v ? new Date(String(v)).toLocaleString() : "—");
export const period = (a: unknown, b: unknown) => `${fmtDate(a)} – ${fmtDate(b)}`;
