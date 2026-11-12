/** Presentation only: leave stored audit findings and calculations untouched. */
export function reportWording(text: string): string {
  return text.replace(/\b1 (encounters|lines|claims|providers|findings|pairs)\b/g, (match, noun: string, offset: number) =>
    offset > 0 && /[\d,.]/.test(text[offset - 1]) ? match : `1 ${noun.slice(0, -1)}`,
  );
}