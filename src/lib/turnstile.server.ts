// Server-side Turnstile verification shared by sign-up, sign-in, magic link and password reset.
// The secret is read only here, inside the call; it is never returned or logged.
import { TURNSTILE_TEST_SECRET, turnstileSiteKey } from "./turnstile-keys";

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

function secret(): string | null {
  if (import.meta.env.DEV) return TURNSTILE_TEST_SECRET;
  return process.env["TURNSTILE_SECRET_KEY"] || null;
}

/** True when both keys are configured, so the challenge is enforced. */
export function turnstileEnabled(): boolean {
  return !!secret() && !!turnstileSiteKey();
}

export async function verifyTurnstile(token: string | null | undefined, ip?: string): Promise<boolean> {
  const s = secret();
  if (!s || !token || token.length > 4096) return false;
  const form = new FormData();
  form.set("secret", s);
  form.set("response", token);
  if (ip && ip !== "unknown") form.set("remoteip", ip);
  const r = await fetch(VERIFY_URL, { method: "POST", body: form, signal: AbortSignal.timeout(10000) }).catch(() => null);
  const v = (await r?.json().catch(() => null)) as { success?: boolean } | null;
  return v?.success === true;
}

/**
 * Checks the real production secret with a dummy token: Cloudflare answers
 * "invalid-input-response" for a valid secret and "invalid-input-secret" otherwise.
 */
export async function checkTurnstileSecret(): Promise<"verified" | "rejected" | "not_configured" | "unavailable"> {
  const s = process.env["TURNSTILE_SECRET_KEY"];
  if (!s) return "not_configured";
  const form = new FormData();
  form.set("secret", s);
  form.set("response", "revlens-integration-check");
  const r = await fetch(VERIFY_URL, { method: "POST", body: form, signal: AbortSignal.timeout(10000) }).catch(() => null);
  const v = (await r?.json().catch(() => null)) as { "error-codes"?: string[] } | null;
  if (!v) return "unavailable";
  const codes = v["error-codes"] ?? [];
  if (codes.includes("invalid-input-secret")) return "rejected";
  return codes.includes("invalid-input-response") ? "verified" : "unavailable";
}
