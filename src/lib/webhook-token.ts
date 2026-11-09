// Shared-secret check for inbound webhooks: header first, timing-safe compare.
// shortcut: the ?token= query form is still accepted until LEGACY_QUERY_UNTIL so the booking tool
// can be switched over; remove the fallback after that date.
export const LEGACY_QUERY_UNTIL = Date.parse("2026-11-11T15:00:00Z");

async function digest(v: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v)));
}

/** Compares fixed-length digests so the time taken never depends on how much of the secret matched. */
export async function safeEqual(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([digest(a), digest(b)]);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

export async function webhookTokenOk(
  req: Request,
  secret: string | undefined,
  now = Date.now(),
): Promise<boolean> {
  if (!secret) return false;
  const header =
    req.headers.get("x-webhook-token") ??
    req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ??
    "";
  if (header) return safeEqual(header, secret);
  const query = new URL(req.url).searchParams.get("token") ?? "";
  if (query && now < LEGACY_QUERY_UNTIL) return safeEqual(query, secret);
  return false;
}
