// Cloudflare Turnstile keys. Preview/dev uses Cloudflare's official always-pass test keys;
// the published site reads the public site key from the TURNSTILE_SITE_KEY server secret at runtime
// (served by /api/public/turnstile-config). https://developers.cloudflare.com/turnstile/troubleshooting/testing/
export const TURNSTILE_TEST_SITE_KEY = "1x00000000000000000000AA";
export const TURNSTILE_TEST_SECRET = "1x0000000000000000000000000000000AA"; // Cloudflare's published test secret, not a real key

/** Server-only: the public site key in effect for this environment. */
export function turnstileSiteKey(): string {
  if (import.meta.env.DEV) return TURNSTILE_TEST_SITE_KEY;
  return (typeof process !== "undefined" && process.env?.["TURNSTILE_SITE_KEY"]) || "";
}
