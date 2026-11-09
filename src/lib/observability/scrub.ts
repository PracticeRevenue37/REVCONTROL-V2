// PHI scrubbing for error-tracking events (PRD 18.3). Shared by browser and server.
// Anything that could identify a person is removed before an event leaves the app:
// names, emails, phone numbers, account/ID numbers, request bodies and file contents.

const SENSITIVE_KEY =
  /(name|email|phone|mobile|fax|account|acct|member|patient|mrn|ssn|dob|birth|address|street|zip|body|data|payload|file|content|text|note|password|token|secret|cookie|authorization|auth|session|npi|claim|ip)/i;
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE = /(\+?\d{1,2}[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/g;
const LONG_NUMBER = /\b\d[\d -]{4,}\d\b/g;
const BEARER = /bearer\s+[A-Za-z0-9._~+/=-]+/gi;
const JWT = /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g;

export function scrubText(value: string, max = 500): string {
  return value
    .replace(JWT, "[token]")
    .replace(BEARER, "Bearer [token]")
    .replace(EMAIL, "[email]")
    .replace(PHONE, "[phone]")
    .replace(LONG_NUMBER, "[number]")
    .slice(0, max);
}

/** Keeps only the URL path; query strings and fragments can carry identifiers. */
export function scrubUrl(url: string | undefined): string | undefined {
  if (!url) return undefined;
  try {
    return scrubText(new URL(url, "http://local").pathname, 200);
  } catch {
    return undefined;
  }
}

export function scrubValue(value: unknown, depth = 0): unknown {
  if (depth > 4) return "[depth]";
  if (typeof value === "string") return scrubText(value);
  if (typeof value === "number" || typeof value === "boolean" || value == null) return value;
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => scrubValue(v, depth + 1));
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>).slice(0, 40)) {
      out[k] = SENSITIVE_KEY.test(k) ? "[redacted]" : scrubValue(v, depth + 1);
    }
    return out;
  }
  return "[unsupported]";
}

export type ErrorReport = {
  message: string;
  type?: string;
  stack?: string;
  url?: string;
  source: "browser" | "server";
  tags?: Record<string, string>;
};

type Frame = { filename?: string; function?: string; lineno?: number; colno?: number };

function frames(stack: string | undefined): Frame[] {
  if (!stack) return [];
  return stack
    .split("\n")
    .slice(1, 30)
    .map((line): Frame | null => {
      const m =
        line.match(/at\s+(?:(.*?)\s+\()?(.*?):(\d+):(\d+)\)?$/) ??
        line.match(/(.*?)@(.*?):(\d+):(\d+)$/);
      if (!m) return null;
      return {
        function: scrubText(m[1] || "?", 80),
        filename: scrubUrl(m[2]) ?? "?",
        lineno: Number(m[3]),
        colno: Number(m[4]),
      };
    })
    .filter((f): f is Frame => !!f)
    .reverse();
}

/** Builds a Sentry event containing only scrubbed, non-identifying fields. */
export function buildSentryEvent(
  r: ErrorReport,
  env: { environment: string; release: string },
  eventId: string,
) {
  const tags: Record<string, string> = { source: r.source };
  for (const [k, v] of Object.entries(r.tags ?? {}).slice(0, 10))
    if (/^[a-z_]{1,32}$/.test(k)) tags[k] = scrubText(String(v), 64);
  return {
    event_id: eventId,
    timestamp: Date.now() / 1000,
    platform: "javascript",
    level: "error",
    environment: env.environment,
    release: env.release,
    tags,
    request: r.url ? { url: scrubUrl(r.url) } : undefined,
    exception: {
      values: [
        {
          type: scrubText(r.type ?? "Error", 80),
          value: scrubText(r.message),
          stacktrace: { frames: frames(r.stack) },
        },
      ],
    },
    // Never send users, IPs, breadcrumbs, request bodies, headers, cookies or extra data.
    user: undefined,
    breadcrumbs: undefined,
    extra: undefined,
    contexts: undefined,
  };
}
