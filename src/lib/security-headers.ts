// HTTP security headers sent on every response (PRD 13.2). Kept here so tests can assert them.
import { THEME_PREPAINT_HASH } from "./theme-prepaint";

function originOf(url: string | undefined): string | null {
  try {
    return url ? new URL(url).origin : null;
  } catch {
    return null;
  }
}

/**
 * Content-Security-Policy. `bookingUrl` (VITE_BOOKING_URL) is the only third-party page allowed in a frame.
 * Scripts: no 'unsafe-inline'. The framework's own inline hydration scripts carry the per-request `nonce`;
 * our theme pre-paint script is allowed by its fixed hash. `dev` (Vite dev server only) keeps
 * 'unsafe-inline' because the dev server injects un-nonced inline scripts.
 */
export function contentSecurityPolicy(bookingUrl?: string, nonce?: string, dev = false): string {
  const booking = originOf(bookingUrl);
  const inline = dev
    ? "'unsafe-inline'"
    : [nonce ? `'nonce-${nonce}'` : "", `'${THEME_PREPAINT_HASH}'`].filter(Boolean).join(" ");
  return [
    "default-src 'self'",
    // With a nonce, 'strict-dynamic' lets only our nonced scripts (and what they load: chunks, Turnstile, consented GTM)
    // run. Scripts the host injects without our nonce (~flock.js page analytics, /__l5e/events telemetry) are blocked.
    `script-src 'self' ${inline}${nonce && !dev ? " 'strict-dynamic'" : ""} https://challenges.cloudflare.com https://www.googletagmanager.com`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: blob: https:",
    "connect-src 'self' https: wss:",
    `frame-src 'self' https://challenges.cloudflare.com${booking ? ` ${booking}` : ""}`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

export function securityHeaderList(
  bookingUrl?: string,
  nonce?: string,
  dev = false,
): [string, string][] {
  return [
    ["Content-Security-Policy", contentSecurityPolicy(bookingUrl, nonce, dev)],
    ["Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload"],
    ["X-Frame-Options", "DENY"],
    ["X-Content-Type-Options", "nosniff"],
    ["Referrer-Policy", "strict-origin-when-cross-origin"],
    [
      "Permissions-Policy",
      "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
    ],
  ];
}

/** 128-bit random nonce, base64. A fresh one per HTML response. */
export function newCspNonce(): string {
  const b = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...b));
}
