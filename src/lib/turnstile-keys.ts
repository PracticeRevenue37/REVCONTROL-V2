// Cloudflare Turnstile site key (public). Preview/dev uses Cloudflare's official
// always-pass test key; the published site uses VITE_TURNSTILE_SITE_KEY from .env.production.
// https://developers.cloudflare.com/turnstile/troubleshooting/testing/
export const TURNSTILE_TEST_SITE_KEY = "1x00000000000000000000AA";
export const TURNSTILE_TEST_SECRET = "1x0000000000000000000000000000000AA"; // Cloudflare's published test secret, not a real key

export function turnstileSiteKey(): string {
  if (import.meta.env.DEV) return TURNSTILE_TEST_SITE_KEY;
  return (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined) || "";
}
