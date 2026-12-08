// Cloudflare Turnstile keys. Dev and Lovable preview deployments use Cloudflare's official always-pass
// test keys; the published site reads the public site key from the TURNSTILE_SITE_KEY server secret
// (served by /api/public/turnstile-config). https://developers.cloudflare.com/turnstile/troubleshooting/testing/
import { getRequest } from "@tanstack/react-start/server";

export const TURNSTILE_TEST_SITE_KEY = "1x00000000000000000000AA";
export const TURNSTILE_TEST_SECRET = "1x0000000000000000000000000000000AA"; // Cloudflare's published test secret, not a real key

const PREVIEW_SUFFIX = /\.(lovable\.app|gpt-eng\.com|gptengineer\.run)$/;
const PREVIEW_LABEL = /^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/;

/** True for Lovable preview hosts only; published slugs and custom domains are never previews. */
export function isPreviewHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (/\.(lovableproject|lovableproject-dev)\.com$/.test(h)) return true;
  if (/^project--[^.]+-dev\.lovable\.app$/.test(h)) return true;
  return PREVIEW_SUFFIX.test(h) && PREVIEW_LABEL.test(h.split(".")[0]);
}

/** Server-only: decided from the URL this deployment was reached on (not a client-supplied header). */
export function usesTestKeys(): boolean {
  // A public host takes its hostname from the Host header, so an explicit production deploy must never fall back to test keys.
  if (typeof process !== "undefined" && process.env?.["APP_ENV"] === "production") return false;
  if (import.meta.env.DEV) return true;
  try {
    const r = getRequest();
    return !!r && isPreviewHost(new URL(r.url).hostname);
  } catch {
    return false;
  } // no request context: fail to real keys
}

/** Server-only: the public site key in effect for this environment. */
export function turnstileSiteKey(): string {
  if (usesTestKeys()) return TURNSTILE_TEST_SITE_KEY;
  return (typeof process !== "undefined" && process.env?.["TURNSTILE_SITE_KEY"]) || "";
}
