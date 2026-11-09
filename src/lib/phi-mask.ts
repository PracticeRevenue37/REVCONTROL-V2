/** Hide patient names and account numbers so a PDF never exposes PHI. */
export function maskName(v: string) {
  return v
    .split(/([\s,]+)/)
    .map((w) => (/^[A-Za-z]/.test(w) ? `${w[0]}•••` : w))
    .join("");
}
export function maskAcct(v: string) {
  const d = v.replace(/\s/g, "");
  return d.length <= 4 ? "••••" : `ACCT••••${d.slice(-4)}`;
}
