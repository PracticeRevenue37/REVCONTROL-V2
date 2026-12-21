/**
 * Direct-Anthropic host allowlist, identical to the Audit Guide route (src/routes/api/assistant.ts).
 * Chart text, summaries and the provider key must never reach a proxy or gateway, so ANTHROPIC_BASE_URL
 * is only accepted when it is exactly https://api.anthropic.com. The returned URL is a constant:
 * nothing from the environment value flows into the request URL.
 */
export const ANTHROPIC_MESSAGES_URL = "https://api.anthropic.com/v1/messages";
export const ANTHROPIC_BASE_NOT_ALLOWED = "ANTHROPIC_BASE_URL_NOT_ALLOWED";

export function isDirectAnthropicBase(raw: string | null | undefined): boolean {
  let base: URL;
  try {
    base = new URL(raw ?? "https://api.anthropic.com");
  } catch {
    return false;
  }
  return !(
    base.protocol !== "https:" ||
    base.hostname !== "api.anthropic.com" ||
    base.port ||
    base.username ||
    base.password ||
    base.pathname !== "/" ||
    base.search ||
    base.hash
  );
}

/** Throws a fixed code (no value echoed) when the configured base is not direct Anthropic. */
export function anthropicMessagesUrl(raw: string | null | undefined): string {
  if (!isDirectAnthropicBase(raw)) throw new Error(ANTHROPIC_BASE_NOT_ALLOWED);
  return ANTHROPIC_MESSAGES_URL;
}
