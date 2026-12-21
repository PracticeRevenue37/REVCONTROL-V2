// Error tracking, structured logs and security events (PRD 18.3). Server-only.
// Sentry is called over its plain HTTP envelope API (works on the edge runtime, no SDK).
// When SENTRY_DSN is missing, error reporting is skipped quietly.
import { buildSentryEvent, scrubText, type ErrorReport } from "@/lib/observability/scrub";
import { serverAppEnv } from "@/lib/app-env";
import { isPrivateAppPath } from "@/lib/tracking";

/** Server switch: TRACKING_ON_APP=false stops browser Sentry relays for app/auth pages and server ad conversions. */
export function trackingOnAppDisabled(flag = process.env["TRACKING_ON_APP"]): boolean {
  return (flag ?? "").trim().toLowerCase() === "false";
}

export function release(): string {
  return (
    process.env["APP_RELEASE"] ??
    (import.meta.env as Record<string, string | undefined>).VITE_APP_RELEASE ??
    "unversioned"
  );
}

type Dsn = { endpoint: string; key: string; raw: string };
export function parseDsn(dsn: string | undefined): Dsn | null {
  if (!dsn) return null;
  try {
    const u = new URL(dsn);
    const project = u.pathname.replace(/^\/+|\/+$/g, "");
    if (!u.username || !project) return null;
    return {
      endpoint: `${u.protocol}//${u.host}/api/${project}/envelope/`,
      key: u.username,
      raw: dsn,
    };
  } catch {
    return null;
  }
}

export function sentryConfigured() {
  return !!parseDsn(process.env["SENTRY_DSN"]);
}

/** Sends one scrubbed error event. Never throws; returns whether Sentry accepted it. */
export async function captureError(
  report: ErrorReport,
): Promise<{ sent: boolean; eventId?: string }> {
  if (trackingOnAppDisabled() && report.source === "browser" && isPrivateAppPath(report.url)) {
    return { sent: false };
  }
  const dsn = parseDsn(process.env["SENTRY_DSN"]);
  if (!dsn) return { sent: false };
  try {
    const eventId = crypto.randomUUID().replace(/-/g, "");
    const event = buildSentryEvent(
      report,
      { environment: serverAppEnv(), release: release() },
      eventId,
    );
    const body = `${JSON.stringify({ event_id: eventId, sent_at: new Date().toISOString() })}\n${JSON.stringify({ type: "event" })}\n${JSON.stringify(event)}`;
    const res = await fetch(dsn.endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-sentry-envelope",
        "X-Sentry-Auth": `Sentry sentry_version=7, sentry_key=${dsn.key}, sentry_client=revlens/1.0`,
      },
      body,
    });
    return { sent: res.ok, eventId };
  } catch {
    return { sent: false };
  }
}

export function errorReport(
  e: unknown,
  source: "server" | "browser",
  tags?: Record<string, string>,
  url?: string,
): ErrorReport {
  const err = e instanceof Error ? e : new Error(typeof e === "string" ? e : "Unknown error");
  return { message: err.message, type: err.name, stack: err.stack, source, tags, url };
}

/** Unverified read of the role claim for logging only — never used for access decisions, never the name. */
export function roleFromRequest(req: Request): string {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return "anonymous";
  const part = token.split(".")[1];
  if (!part) return "service";
  try {
    const claims = JSON.parse(atob(part.replace(/-/g, "+").replace(/_/g, "/"))) as {
      role?: string;
      app_metadata?: { role?: string };
      user_role?: string;
    };
    const role = claims.user_role ?? claims.app_metadata?.role ?? claims.role ?? "unknown";
    return /^[a-z_]{1,32}$/.test(role) ? role : "unknown";
  } catch {
    return "unknown";
  }
}

export type LogLine = {
  kind: "request" | "job";
  request_id: string;
  role: string;
  fn: string;
  duration_ms: number;
  result: number | string;
};

/** One JSON line per request or job. Only fixed fields: no names, emails, bodies or query strings. */
export function logLine(l: LogLine) {
  // eslint-disable-next-line no-console -- fixed-field JSON only (codes, counts, ids); never PHI
  console.log(
    JSON.stringify({
      ts: new Date().toISOString(),
      env: serverAppEnv(),
      ...l,
      fn: scrubText(l.fn, 120),
    }),
  );
}

export const SECURITY_EVENT_KINDS = [
  "login_success",
  "login_failed",
  "password_reset_requested",
  "password_changed",
  "mfa_added",
  "mfa_removed",
  "account_locked",
] as const;
export type SecurityEventKind = (typeof SECURITY_EVENT_KINDS)[number];

/** Writes one security event (hashes and user id only). Monitoring must never break the action it observes. */
export async function recordSecurityEvent(
  kind: SecurityEventKind,
  ids: { userId?: string | null; emailHash?: string | null; ipHash?: string | null } = {},
) {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("security_events").insert({
      kind,
      user_id: ids.userId ?? null,
      email_hash: ids.emailHash ?? null,
      ip_hash: ids.ipHash ?? null,
    });
  } catch {
    /* ignore */
  }
}

export type ServerErrorSource = "rpc" | "service" | "request" | "test";
const clean = (v: string, re: RegExp, max: number, fallback: string) => {
  const s = v.slice(0, max);
  return re.test(s) ? s : fallback;
};

/** One fixed-field row in server_errors (code, function, time, org). Never message text or PHI. Never throws. */
export async function recordServerError(e: {
  source: ServerErrorSource;
  fn: string;
  code: string;
  orgId?: string | null;
}) {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("server_errors").insert({
      source: e.source,
      fn: clean(e.fn, /^[A-Za-z0-9_./: -]{1,120}$/, 120, "unknown"),
      code: clean(e.code, /^[A-Za-z0-9_]{1,40}$/, 40, "UNKNOWN"),
      org_id: e.orgId && /^[0-9a-f-]{36}$/i.test(e.orgId) ? e.orgId : null,
    });
  } catch {
    /* monitoring must never break the request */
  }
}
