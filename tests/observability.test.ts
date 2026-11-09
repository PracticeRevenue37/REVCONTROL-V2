import { describe, expect, it } from "vitest";
import { buildSentryEvent, scrubText, scrubValue } from "@/lib/observability/scrub";
import { evaluateAlerts, type HealthSnapshot } from "@/backend/fns/_shared/alerts.server";
import { healthFrom } from "@/backend/fns/_shared/health.server";
import { parseDsn } from "@/backend/fns/_shared/observability.server";
import { hourlyLogins } from "@/lib/admin/control-center";

const base: HealthSnapshot = {
  queue_waiting: 0,
  queue_running: 0,
  queue_stale: 0,
  oldest_waiting_seconds: 0,
  failed_jobs_1h: 0,
  email_sent_24h: 0,
  email_failed_24h: 0,
  failed_login_peak_1h: 0,
  reference_overdue: 0,
  ai_errors_1h: 0,
};
const kinds = (s: Partial<HealthSnapshot>) => evaluateAlerts({ ...base, ...s }).map((a) => a.kind);

describe("PHI scrubbing before Sentry", () => {
  it("removes emails, phone numbers and account numbers from text", () => {
    const out = scrubText("Failed for jane.doe@example.com phone (555) 123-4567 acct 123456789");
    expect(out).not.toContain("jane.doe@example.com");
    expect(out).not.toContain("555");
    expect(out).not.toContain("123456789");
  });
  it("drops name, body and file content fields entirely", () => {
    const out = scrubValue({
      patientName: "Jane Doe",
      body: '{"x":1}',
      fileContents: "MRN,DOB",
      count: 3,
    }) as Record<string, unknown>;
    expect(out.patientName).toBe("[redacted]");
    expect(out.body).toBe("[redacted]");
    expect(out.fileContents).toBe("[redacted]");
    expect(out.count).toBe(3);
  });
  it("tags environment and release and sends no user, query string or extra data", () => {
    const e = buildSentryEvent(
      {
        message: "boom for a@b.co",
        source: "server",
        url: "https://x.test/app/claims?patient=Jane",
      },
      { environment: "staging", release: "r1" },
      "id1",
    );
    expect(e.environment).toBe("staging");
    expect(e.release).toBe("r1");
    expect(e.request?.url).toBe("/app/claims");
    expect(e.user).toBeUndefined();
    expect(e.extra).toBeUndefined();
    expect(JSON.stringify(e)).not.toContain("a@b.co");
  });
  it("skips quietly when the DSN is missing or malformed", () => {
    expect(parseDsn(undefined)).toBeNull();
    expect(parseDsn("not a url")).toBeNull();
    expect(parseDsn("https://pub@o1.ingest.sentry.io/42")?.endpoint).toBe(
      "https://o1.ingest.sentry.io/api/42/envelope/",
    );
  });
});

describe("admin alert rules", () => {
  it("fires on any failed audit job in the last hour", () => {
    expect(kinds({ failed_jobs_1h: 1 })).toEqual(["failed_audit_run"]);
  });
  it("fires when a queue job has waited over 15 minutes", () => {
    expect(kinds({ queue_stale: 1 })).toEqual(["queue_stale"]);
  });
  it("ignores email rate on fewer than 5 emails in 24 hours", () => {
    expect(kinds({ email_sent_24h: 3, email_failed_24h: 1 })).toEqual([]);
  });
  it("email at 80% fires, at 90% does not", () => {
    expect(kinds({ email_sent_24h: 80, email_failed_24h: 20 })).toEqual(["email_delivery_low"]);
    expect(kinds({ email_sent_24h: 90, email_failed_24h: 10 })).toEqual([]);
  });
  it("fires at 10 failed logins on one account in an hour, not at 9", () => {
    expect(kinds({ failed_login_peak_1h: 10 })).toEqual(["failed_logins_account"]);
    expect(kinds({ failed_login_peak_1h: 9 })).toEqual([]);
  });
  it("fires for overdue reference data and AI errors", () => {
    expect(kinds({ reference_overdue: 1, ai_errors_1h: 2 })).toEqual([
      "reference_overdue",
      "ai_errors",
    ]);
  });
  it("quiet snapshot sends nothing", () => {
    expect(kinds({})).toEqual([]);
  });
});

describe("health", () => {
  it("reports down when the database is unreachable", () => {
    expect(healthFrom(null, true, true, true).status).toBe("down");
  });
  it("reports degraded when queue jobs wait over 15 minutes", () => {
    expect(healthFrom({ ...base, queue_stale: 1 }, true, true, true).checks.queue).toBe("degraded");
  });
  it("marks missing AI/email keys as not connected without failing overall", () => {
    const h = healthFrom(base, true, false, false);
    expect(h.checks.ai).toBe("not_configured");
    expect(h.status).toBe("ok");
  });
});

describe("login activity", () => {
  it("counts sign-ins per UTC hour", () => {
    const h = hourlyLogins(
      [
        { at: "2026-10-28T09:10:00Z", ok: true },
        { at: "2026-10-28T09:50:00Z", ok: false },
        { at: "2026-10-27T09:00:00Z", ok: true },
      ],
      "2026-10-28",
    );
    expect(h[9]).toEqual({ hour: 9, ok: 1, failed: 1 });
  });
});

describe("Gmail daily limit warning", () => {
  it("warns at 400 emails sent in 24 hours", () =>
    expect(kinds({ email_sent_24h: 400 })).toContain("email_daily_limit_near"));
  it("stays quiet at 399", () =>
    expect(kinds({ email_sent_24h: 399 })).not.toContain("email_daily_limit_near"));
});
