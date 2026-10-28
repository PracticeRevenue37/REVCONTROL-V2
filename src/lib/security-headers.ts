// HTTP security headers sent on every response (PRD 13.2). Kept here so tests can assert them.

function originOf(url: string | undefined): string | null {
  try { return url ? new URL(url).origin : null; } catch { return null; }
}

/** Content-Security-Policy. `bookingUrl` (VITE_BOOKING_URL) is the only third-party page allowed in a frame. */
export function contentSecurityPolicy(bookingUrl?: string): string {
  const booking = originOf(bookingUrl);
  return [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com https://www.googletagmanager.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: blob: https:",
    "connect-src 'self' https: wss:",
    `frame-src 'self' https://challenges.cloudflare.com${booking ? ` ${booking}` : ''}`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    'upgrade-insecure-requests',
  ].join('; ');
}

export function securityHeaderList(bookingUrl?: string): [string, string][] {
  return [
    ['Content-Security-Policy', contentSecurityPolicy(bookingUrl)],
    ['Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload'],
    ['X-Frame-Options', 'DENY'],
    ['X-Content-Type-Options', 'nosniff'],
    ['Referrer-Policy', 'strict-origin-when-cross-origin'],
    ['Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()'],
    ['Cross-Origin-Opener-Policy', 'same-origin'],
  ];
}
