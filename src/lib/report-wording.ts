/** Presentation only: leave stored audit findings and calculations untouched. */
export function reportWording(text: string): string {
  return text.replace(/\$(-?\d[\d,]*(?:\.\d{1,2})?)/g, (_match, amount: string) => `$${Number(amount.replaceAll(",", "")).toLocaleString("en-US", { minimumFractionDigits: /\.[0-9]*[1-9]/.test(amount) ? 2 : 0, maximumFractionDigits: 2 })}`).replace(/\b1 (encounters|lines|claims|providers|findings|pairs)\b/g, (match, noun: string, offset: number) =>
    offset > 0 && /[\d,.]/.test(text[offset - 1]) ? match : `1 ${noun.slice(0, -1)}`,
  );
}