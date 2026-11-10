export type DisclosureChannel = "email" | "ai" | "log";
export function disclosureViolation(
  text: string,
  channel: DisclosureChannel,
  names: string[] = [],
): boolean {
  const plain = text
    .replace(/<[^>]*>/g, " ")
    .replace(/&#(?:x([0-9a-f]+)|(\d+));/gi, (_, hex, dec) => {
      const point = parseInt(hex ?? dec, hex ? 16 : 10);
      return point >= 0 && point <= 0x10ffff ? String.fromCodePoint(point) : "";
    })
    .replace(/&dollar;/gi, "$")
    .replace(/\\"/g, '"');
  if (
    names.some(
      (name) => name.trim().length >= 2 && plain.toLowerCase().includes(name.trim().toLowerCase()),
    )
  )
    return true;
  if (
    /\b\d{3}-\d{2}-\d{4}\b|\b(?:dob|date of birth|member\s*(?:id|number|#)|patient name|mrn)"?\s*[:=#-]\s*"?(?!\[REDACTED\]|\[NAME\])[^\s<]+/i.test(
      plain,
    )
  )
    return true;
  if (
    channel === "ai" &&
    (/[\w.+-]+@[\w-]+\.[\w.]+/.test(plain) ||
      /\(?\b\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}\b/.test(plain) ||
      /\b\d{1,6}\s+(?:[A-Za-z0-9.]+\s){1,4}(?:street|st|avenue|ave|road|rd|boulevard|blvd|lane|ln|drive|court|ct|way|place|pl|circle|cir)\b/i.test(
        plain,
      ))
  )
    return true;
  return channel === "email" && /[$€£]\s*\d|\b\d[\d,.]*\s*(?:USD|dollars)\b/i.test(plain);
}
export async function guardDisclosure(
  text: string,
  channel: DisclosureChannel,
  names: string[] = [],
) {
  if (!disclosureViolation(text, channel, names)) return;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  await supabaseAdmin.from("security_events").insert({ kind: `disclosure_blocked:${channel}` });
  throw new Error("DISCLOSURE_BLOCKED");
}
/** Logs a fixed code only; never interpolate exception text or PHI. */
export function safeServerLog(code: string) {
  console.error(/^[A-Z_]{1,64}$/.test(code) ? code : "UNSAFE_LOG_BLOCKED");
}
