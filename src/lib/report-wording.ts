/** Presentation only: leave stored audit findings and calculations untouched. */
export function reportWording(text: string | null | undefined): string {
  if (text == null) return "Not available";
  return text.replace(/\bcigna\b/gi, "CIGNA").replace(/\$(-?\d+(?:,\d{3})*(?:\.\d{1,2})?)/g, (_match, amount: string) => `$${Number(amount.replaceAll(",", "")).toLocaleString("en-US", { minimumFractionDigits: /\.[0-9]*[1-9]/.test(amount) ? 2 : 0, maximumFractionDigits: 2 })}`).replace(/\b1 (encounters|lines|claims|providers|findings|pairs)\b/g, (match, noun: string, offset: number) =>
    offset > 0 && /[\d,.]/.test(text[offset - 1]) ? match : `1 ${noun.slice(0, -1)}`,
  );
}

export function denialReasonLabel(value: string | null | undefined): string {
  const labels: Record<string, string> = {
    missing_info: "Missing info", authorization: "Prior authorization", prior_authorization: "Prior authorization",
    credentialing: "Credentialing", eligibility: "Eligibility", cob: "COB", medical_necessity: "Medical necessity",
    coding: "Coding/bundling", bundling: "Coding/bundling", coding_bundling: "Coding/bundling",
  };
  return value ? labels[value.toLowerCase()] ?? value.replaceAll("_", " ") : "Not available";
}