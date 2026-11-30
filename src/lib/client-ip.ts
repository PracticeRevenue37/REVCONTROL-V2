const IPV4_OR_V6 = /^(?:(?:\d{1,3}\.){3}\d{1,3}|[0-9a-f:]{3,45})$/i;

function isValidIp(value: string): boolean {
  if (!IPV4_OR_V6.test(value)) return false;
  if (value.includes(".")) {
    const parts = value.split(".");
    return parts.length === 4 && parts.every((p) => /^\d{1,3}$/.test(p) && Number(p) <= 255);
  }
  return value.includes(":");
}

function isPrivateIp(ip: string): boolean {
  return (
    ip === "::1" ||
    /^127\./.test(ip) ||
    /^10\./.test(ip) ||
    /^192\.168\./.test(ip) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ||
    /^169\.254\./.test(ip) ||
    /^f[cd][0-9a-f]{2}:/i.test(ip) ||
    /^fe80:/i.test(ip)
  );
}

/**
 * Capture the client IP safely: prefer Cloudflare's CF-Connecting-IP (not client-controlled).
 * When falling back to X-Forwarded-For, take the right-most entry added by our trusted proxy,
 * never the spoofable left-most entry, then fall back to X-Real-IP.
 */
export function extractClientIp(request: Request): string {
  const cfIp = request.headers.get("cf-connecting-ip")?.trim() ?? "";
  if (isValidIp(cfIp)) return cfIp;

  const forwarded = (request.headers.get("x-forwarded-for") ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter(isValidIp);
  const fromRight = [...forwarded].reverse();
  const rightMostPublic = fromRight.find((ip) => !isPrivateIp(ip));
  if (rightMostPublic) return rightMostPublic;
  if (fromRight[0]) return fromRight[0];

  const realIp = request.headers.get("x-real-ip")?.trim() ?? "";
  if (isValidIp(realIp)) return realIp;
  return "";
}