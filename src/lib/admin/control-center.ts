export type WindowKey = "1D" | "1W" | "1M";
export type EventRow = { at: string; ok: boolean; code?: string; connectionTest?: boolean };
export type ControlData = {
  aiMetrics?: ReturnType<typeof import("@/lib/ai-metrics").recordedAiMetrics>;
  auditCosts?: ReturnType<typeof import("@/lib/ai-metrics").recordedAuditCosts> | null;
  generatedAt: string;
  auditRate: number | null;
  aiRate: number | null;
  support: { open: number; waiting: number } | null;
  users: {
    total: number;
    enabled: number;
    active: number;
    roles: { role: string; count: number; withoutMfa: number }[];
  } | null;
  uploads: { at: string; type: string }[] | null;
  audits: EventRow[] | null;
  services: { label: string; rate: number | null; events: EventRow[] | null }[];
  reference: { dataset: string; status: string; loadedAt: string | null }[] | null;
  unavailable: string[];
  ai: {
    configured: boolean;
    status: "connected" | "error" | "no_calls" | "not_configured" | "unavailable";
    lastSuccess: string | null;
    lastError: string | null;
    events: EventRow[] | null;
  };
  jobs: {
    lastRun: string | null;
    lastOk: boolean | null;
    lastSuccess: string | null;
    nextRun: string;
    schedule: string;
    events: EventRow[] | null;
  };
  chatPaused: boolean | null;
  actions: Record<string, boolean>;
  security: {
    failed24h: number;
    suspicious: number;
    locked: number | null;
    logins: EventRow[];
    failedEvents: EventRow[];
    lockEvents: EventRow[];
  } | null;
  health: import("@/backend/fns/_shared/health.server").Health | null;
};
export const ALERT_TYPES = [
  { kind: "failed_audit_run", label: "Failed audit run" },
  { kind: "queue_stale", label: "Queue waiting > 15 min" },
  { kind: "email_delivery_low", label: "Email delivery < 90%" },
  { kind: "failed_logins_account", label: "10+ failed sign-ins" },
  { kind: "reference_overdue", label: "Reference data overdue" },
  { kind: "ai_errors", label: "AI service errors" },
  { kind: "email_daily_limit_near", label: "400+ emails in 24 h" },
] as const;
/** Hourly login counts (UTC) for one day, split into successful and failed. */
export function hourlyLogins(events: EventRow[], date: string) {
  const start = Date.parse(`${date}T00:00:00Z`);
  const ok = countBuckets(
      events.filter((e) => e.ok),
      start,
      24,
      36e5,
    ),
    failed = countBuckets(
      events.filter((e) => !e.ok),
      start,
      24,
      36e5,
    );
  return ok.map((n, h) => ({ hour: h, ok: n, failed: failed[h] }));
}
export const percentage = (ok: number, total: number) =>
  total > 0 ? Math.round((ok / total) * 1000) / 10 : null;
export function countBuckets(
  events: { at: string }[],
  start: number,
  buckets: number,
  width: number,
) {
  const counts = Array.from({ length: buckets }, () => 0);
  for (const e of events) {
    const i = Math.floor((Date.parse(e.at) - start) / width);
    if (i >= 0 && i < buckets) counts[i] += 1;
  }
  return counts;
}
// Staff (admin) authenticator requirement for the Control Center. Set to true to require the 6-digit code again.
export const STAFF_MFA_REQUIRED = true;
export function allowControlCenter(
  role: string | undefined,
  aal: string | undefined,
  mfaRequired = STAFF_MFA_REQUIRED,
) {
  return role === "admin" && (!mfaRequired || aal === "aal2");
}
export const ADMIN_ACTIONS = [
  "hourly",
  "emails",
  "integrity",
  "retry",
  "reference",
  "pause",
] as const;
