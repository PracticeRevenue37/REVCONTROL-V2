// Server-side Turnstile verification shared by sign-up, sign-in, magic link and password reset.
// The secret is read only here, inside the call; it is never returned or logged.
import { TURNSTILE_TEST_SECRET, turnstileSiteKey, usesTestKeys } from "./turnstile-keys";

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

function secret(): string | null {
  if (usesTestKeys()) return TURNSTILE_TEST_SECRET;
  return process.env["TURNSTILE_SECRET_KEY"] || null;
}

/** Production must enforce the gate even when a key is missing. */
export function turnstileEnabled(): boolean {
  return process.env["APP_ENV"] === "production" || (!!secret() && !!turnstileSiteKey());
}

export async function verifyTurnstile(
  token: string | null | undefined,
  ip?: string,
): Promise<boolean> {
  const s = secret();
  if (!s || !token || token.length > 4096) return false;
  const form = new FormData();
  form.set("secret", s);
  form.set("response", token);
  if (ip && ip !== "unknown") form.set("remoteip", ip);
  const r = await fetch(VERIFY_URL, {
    method: "POST",
    body: form,
    signal: AbortSignal.timeout(10000),
  }).catch(() => null);
  const v = (await r?.json().catch(() => null)) as { success?: boolean } | null;
  return v?.success === true;
}

/**
 * Checks the real production secret with a dummy token: Cloudflare answers
 * "invalid-input-response" for a valid secret and "invalid-input-secret" otherwise.
 */
export async function checkTurnstileSecret(): Promise<
  "verified" | "rejected" | "not_configured" | "unavailable"
> {
  const s = process.env["TURNSTILE_SECRET_KEY"];
  if (!s) return "not_configured";
  const form = new FormData();
  form.set("secret", s);
  form.set("response", "revlens-integration-check");
  const r = await fetch(VERIFY_URL, {
    method: "POST",
    body: form,
    signal: AbortSignal.timeout(10000),
  }).catch(() => null);
  const v = (await r?.json().catch(() => null)) as { "error-codes"?: string[] } | null;
  if (!v) return "unavailable";
  const codes = v["error-codes"] ?? [];
  if (codes.includes("invalid-input-secret")) return "rejected";
  return codes.includes("invalid-input-response") ? "verified" : "unavailable";
}

/**
 * Whether the sign-in service itself enforces CAPTCHA. Turnstile tokens are single-use, so when the
 * sign-in service checks the token we must not spend it first. Probed with a fake token on a
 * no-create sign-in-link request for a reserved .invalid address (never sends email); cached 5 min.
 */
let probe: { at: number; on: boolean } | null = null;
export async function authCaptchaEnforced(): Promise<boolean> {
  if (usesTestKeys()) return false; // test tokens are verified by us; the sign-in service only knows the real secret
  if (probe && Date.now() - probe.at < 300_000) return probe.on;
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) return false;
  const r = await fetch(`${url}/auth/v1/otp`, {
    method: "POST",
    headers: { apikey: key, "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "captcha-probe@revlens.invalid",
      create_user: false,
      gotrue_meta_security: { captcha_token: "revlens-probe" },
    }),
    signal: AbortSignal.timeout(8000),
  }).catch(() => null);
  if (!r) return probe?.on ?? false;
  const body = (await r.json().catch(() => ({}))) as { error_code?: string; msg?: string };
  const on = isCaptchaFailure(body);
  probe = { at: Date.now(), on };
  return on;
}
export function isCaptchaFailure(b: {
  error_code?: string;
  code?: string;
  msg?: string;
  message?: string;
}): boolean {
  return b.error_code === "captcha_failed" || /captcha/i.test(b.msg ?? b.message ?? "");
}

/** Gate for sign-in actions: our own check while the sign-in service does not verify, else leave the token for it. */
export async function authTurnstileOk(
  token: string | null | undefined,
  ip?: string,
): Promise<boolean> {
  if (process.env["APP_ENV"] === "production" && (!secret() || !turnstileSiteKey()))
    return false;
  if (!turnstileEnabled()) return true;
  if (await authCaptchaEnforced()) return !!token && token.length <= 4096;
  return verifyTurnstile(token, ip);
}
