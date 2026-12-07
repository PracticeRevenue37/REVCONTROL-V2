import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderEmail } from "@/lib/email-templates";
import { deliver, emailProvider, providerConfigured } from "@/backend/fns/email-delivery.server";
import {
  ZOHO_GATEWAY,
  clearZohoTokenCache,
  zohoConfigured,
  zohoMode,
  zohoRequest,
  zohoStatus,
} from "@/backend/fns/_shared/zoho.server";
import { toZohoLead } from "@/backend/fns/crm-sync.server";
import { sendConversions } from "@/backend/fns/daily-jobs.server";
import { browserErrorReportingAllowed } from "@/lib/observability/browser";
import { buildSentryEvent, scrubValue } from "@/lib/observability/scrub";
import { captureError, trackingOnAppDisabled } from "@/backend/fns/_shared/observability.server";
import { isPrivateAppPath, tagsAllowed } from "@/lib/tracking";

beforeEach(() => {
  clearZohoTokenCache();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Email portability (Paubox without LOVABLE_API_KEY)", () => {
  const mail = {
    to: "practice@example.test",
    ...renderEmail("report_ready", {}, "https://revcontrolai.com"),
    template: "report_ready",
    idempotencyKey: "portability-test-1",
  };

  it("keeps managed as default when EMAIL_PROVIDER is unset or unrecognized", () => {
    vi.stubEnv("EMAIL_PROVIDER", "");
    expect(emailProvider()).toBe("managed");
    vi.stubEnv("EMAIL_PROVIDER", "unknown");
    expect(emailProvider()).toBe("managed");
  });

  it("sends via Paubox using PAUBOX_API_KEY alone when EMAIL_PROVIDER=paubox", async () => {
    vi.stubEnv("APP_ENV", "production");
    vi.stubEnv("EMAIL_PROVIDER", "paubox");
    vi.stubEnv("PAUBOX_API_KEY", "synthetic-paubox-key");
    vi.stubEnv("LOVABLE_API_KEY", "");
    const fetchMock = vi
      .fn()
      .mockResolvedValue(Response.json({ data: "Service OK", sourceTrackingId: "trk-1" }));
    vi.stubGlobal("fetch", fetchMock);

    expect(emailProvider()).toBe("paubox");
    expect(providerConfigured()).toBe(true);
    expect(await deliver(mail)).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("https://api.paubox.com/v1/email/messages");
    expect(fetchMock.mock.calls[0]?.[1]?.headers).toMatchObject({
      Authorization: "Bearer synthetic-paubox-key",
    });
  });

  it("refuses attachments even when EMAIL_PROVIDER=paubox", async () => {
    vi.stubEnv("APP_ENV", "production");
    vi.stubEnv("EMAIL_PROVIDER", "paubox");
    vi.stubEnv("PAUBOX_API_KEY", "synthetic-paubox-key");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(
      await deliver({
        ...mail,
        attachments: [{ filename: "x.pdf", contentBase64: "UERG", contentType: "application/pdf" }],
      }),
    ).toEqual({ ok: false, code: "EMAIL_ATTACHMENTS_FORBIDDEN" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("Zoho portability (gateway default vs direct OAuth)", () => {
  it("defaults to gateway mode and checks gateway keys", () => {
    vi.stubEnv("ZOHO_MODE", "");
    vi.stubEnv("LOVABLE_API_KEY", "lov-key");
    vi.stubEnv("ZOHO_CRM_API_KEY", "zoho-conn-key");
    expect(zohoMode()).toBe("gateway");
    expect(zohoConfigured()).toBe(true);

    vi.stubEnv("ZOHO_CRM_API_KEY", "");
    expect(zohoConfigured()).toBe(false);
  });

  it("uses gateway URL and headers in default gateway mode", async () => {
    vi.stubEnv("ZOHO_MODE", "");
    vi.stubEnv("LOVABLE_API_KEY", "lov-key");
    vi.stubEnv("ZOHO_CRM_API_KEY", "zoho-conn-key");
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ data: [{ status: "success" }] }));
    vi.stubGlobal("fetch", fetchMock);

    await zohoRequest("/Tasks", { method: "POST", body: JSON.stringify({ data: [] }) });
    expect(fetchMock.mock.calls[0]?.[0]).toBe(`${ZOHO_GATEWAY}/Tasks`);
    const headers = fetchMock.mock.calls[0]?.[1]?.headers as Headers;
    expect(headers.get("Authorization")).toBe("Bearer lov-key");
    expect(headers.get("X-Connection-Api-Key")).toBe("zoho-conn-key");
  });

  it("uses direct OAuth refresh and caches access token when ZOHO_MODE=direct", async () => {
    vi.stubEnv("ZOHO_MODE", "direct");
    vi.stubEnv("LOVABLE_API_KEY", "");
    vi.stubEnv("ZOHO_CRM_API_KEY", "");
    vi.stubEnv("ZOHO_CLIENT_ID", "cid");
    vi.stubEnv("ZOHO_CLIENT_SECRET", "csec");
    vi.stubEnv("ZOHO_REFRESH_TOKEN", "rtok");
    vi.stubEnv("ZOHO_ACCOUNTS_URL", "https://accounts.zoho.com");
    vi.stubEnv("ZOHO_API_URL", "https://www.zohoapis.com");

    expect(zohoMode()).toBe("direct");
    expect(zohoConfigured()).toBe(true);

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ access_token: "fresh-tok", expires_in: 3600 }))
      .mockResolvedValueOnce(Response.json({ data: [{ status: "success" }] }))
      .mockResolvedValueOnce(Response.json({ users: [{ id: "1" }] }));
    vi.stubGlobal("fetch", fetchMock);

    await zohoRequest("/Leads/upsert", { method: "POST", body: JSON.stringify({ data: [] }) });
    expect(await zohoStatus()).toBe("ok");

    expect(fetchMock).toHaveBeenCalledTimes(3); // 1 token refresh + 2 API calls (cached)
    expect(fetchMock.mock.calls[0]?.[0]).toBe("https://accounts.zoho.com/oauth/v2/token");
    expect(fetchMock.mock.calls[1]?.[0]).toBe("https://www.zohoapis.com/crm/v6/Leads/upsert");
    expect((fetchMock.mock.calls[1]?.[1]?.headers as Headers).get("Authorization")).toBe(
      "Zoho-oauthtoken fresh-tok",
    );
    expect(fetchMock.mock.calls[2]?.[0]).toBe(
      "https://www.zohoapis.com/crm/v6/users?type=CurrentUser",
    );
  });

  it("reports not_configured in direct mode when any OAuth secret is missing", async () => {
    vi.stubEnv("ZOHO_MODE", "direct");
    vi.stubEnv("ZOHO_CLIENT_ID", "cid");
    vi.stubEnv("ZOHO_CLIENT_SECRET", "");
    vi.stubEnv("ZOHO_REFRESH_TOKEN", "rtok");
    expect(zohoConfigured()).toBe(false);
    expect(await zohoStatus()).toBe("not_configured");
  });

  it("keeps lead payloads free of patient, claim and dollar fields", () => {
    const lead = toZohoLead(
      {
        org_id: "org-1",
        crm_lead_id: null,
        lead_status: "report_delivered",
        contact: { full_name: "Alex Owner", email: "owner@clinic.test", phone: "555-0100" },
        practice: { name: "Clinic", specialty: "Family medicine", provider_count: 3, pm_system: "eCW" },
        utm: { utm_source: "google" },
        consent: { contact: true, text: null, at: "2026-12-01", ip: null },
        baa_signed_at: "2026-12-01",
        call_booked_at: null,
        audit: {
          run_id: "run-1",
          headline_usd: 12747,
          max_denial_rate_pct: 9,
          days_in_ar: 62,
          top_findings: ["Preventable denials"],
          report_path: "/app/audits/run-1/report",
        },
        tier2: null,
      },
      "report_delivered",
      "https://revcontrolai.com",
    );
    const serialized = JSON.stringify(lead);
    expect(serialized).not.toContain("12747");
    expect(serialized).not.toMatch(/\$/);
    expect(Object.keys(lead)).not.toContain("patient_name");
    expect(Object.keys(lead)).not.toContain("claim_number");
  });
});

describe("Analytics and monitoring portability switches", () => {
  it("blocks browser Sentry relays on app/admin/auth pages when VITE_APP_TRACKING_ON_APP=false while keeping marketing pages", () => {
    for (const p of ["/app", "/app/claims", "/admin/orgs", "/mfa", "/login", "/signup", "/reset-password"]) {
      expect(isPrivateAppPath(p)).toBe(true);
      expect(browserErrorReportingAllowed(p, "false")).toBe(false);
      expect(browserErrorReportingAllowed(p, undefined)).toBe(true);
      expect(tagsAllowed(p, false, true, true, "GTM-TEST")).toBe(false);
    }
    for (const p of ["/", "/free-audit", "/sample-report", "/security"]) {
      expect(isPrivateAppPath(p)).toBe(false);
      expect(browserErrorReportingAllowed(p, "false")).toBe(true);
      expect(tagsAllowed(p, false, true, true, "GTM-TEST")).toBe(true);
    }
  });

  it("blocks server-relayed browser Sentry events for private paths when TRACKING_ON_APP=false", async () => {
    vi.stubEnv("SENTRY_DSN", "https://pub@o1.ingest.sentry.io/42");
    vi.stubEnv("TRACKING_ON_APP", "false");
    const fetchMock = vi.fn().mockResolvedValue(new Response("", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    expect(trackingOnAppDisabled()).toBe(true);
    expect(
      await captureError({ message: "boom", source: "browser", url: "https://revcontrolai.com/app/claims" }),
    ).toEqual({ sent: false });
    expect(fetchMock).not.toHaveBeenCalled();

    // Marketing page errors still forward when SENTRY_DSN is set.
    expect(
      (await captureError({ message: "boom", source: "browser", url: "https://revcontrolai.com/free-audit" })).sent,
    ).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("confirms Sentry event builder drops bodies, headers, cookies, users, IPs, breadcrumbs and PHI keys", () => {
    const event = buildSentryEvent(
      {
        message: "Error for Patient, Test 12 email a@b.co phone 555-123-4567 claim 987654321",
        source: "server",
        url: "https://revcontrolai.com/app/claims?patient=Test&mrn=12345",
        tags: { fn: "parse_file" },
      },
      { environment: "production", release: "v1" },
      "evt1",
    );
    expect(event.user).toBeUndefined();
    expect(event.breadcrumbs).toBeUndefined();
    expect(event.extra).toBeUndefined();
    expect(event.contexts).toBeUndefined();
    expect(event.request).toEqual({ url: "/app/claims" });
    const raw = JSON.stringify(event);
    expect(raw).not.toContain("a@b.co");
    expect(raw).not.toContain("555-123-4567");
    expect(raw).not.toContain("987654321");
    expect(raw).not.toContain("mrn=12345");

    const scrubbed = scrubValue({
      body: "raw request body",
      cookie: "sb-secret=1",
      authorization: "Bearer xyz",
      ip: "203.0.113.10",
      patient_name: "Patient, Test 1",
      dob: "1980-01-01",
      claim_number: "CLM-10001",
    }) as Record<string, unknown>;
    for (const v of Object.values(scrubbed)) expect(v).toBe("[redacted]");
  });

  it("stops daily-jobs Meta CAPI and GA4 server calls when TRACKING_ON_APP=false and sends no patient/claim data when enabled", async () => {
    const updates: Record<string, unknown>[] = [];
    const makeDb = () =>
      ({
        from: () => {
          const q = {
            select: () => q,
            in: () => q,
            lt: () => q,
            order: () => q,
            limit: async () => ({ data: [{ id: 10, attempts: 0 }] }),
            update: (patch: Record<string, unknown>) => ({
              eq: async () => {
                updates.push(patch);
                return { error: null };
              },
            }),
          };
          return q;
        },
        rpc: async () => ({
          data: {
            id: 10,
            event: "report_delivered",
            event_time: 1765000000,
            email: "owner@clinic.test",
            consent: true,
            gclid: "g1",
            fbclid: "fb1",
            captured_at: "2026-12-01T00:00:00Z",
            utm_source: "google",
            utm_campaign: "audit",
          },
        }),
      }) as never;

    vi.stubEnv("META_PIXEL_ID", "123456");
    vi.stubEnv("META_CAPI_TOKEN", "meta-tok");
    vi.stubEnv("GA4_MEASUREMENT_ID", "G-TEST");
    vi.stubEnv("GA4_API_SECRET", "ga-sec");
    vi.stubEnv("TRACKING_ON_APP", "false");
    const fetchOff = vi.fn();
    vi.stubGlobal("fetch", fetchOff);

    const offRes = await sendConversions(makeDb());
    expect(offRes).toEqual({ sent: 0, skipped: 1, failed: 0 });
    expect(fetchOff).not.toHaveBeenCalled();
    expect(updates[0]).toEqual({ status: "skipped", error: "tracking disabled on app" });

    // When TRACKING_ON_APP is unset, payloads contain only hashed email + funnel/UTM metadata, no raw email/patient/claim data.
    vi.stubEnv("TRACKING_ON_APP", "");
    const fetchOn = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchOn);
    const onRes = await sendConversions(makeDb());
    expect(onRes).toEqual({ sent: 1, skipped: 0, failed: 0 });
    expect(fetchOn).toHaveBeenCalledTimes(2);
    const metaBody = String(fetchOn.mock.calls[0]?.[1]?.body ?? "");
    const gaBody = String(fetchOn.mock.calls[1]?.[1]?.body ?? "");
    expect(metaBody).not.toContain("owner@clinic.test");
    expect(gaBody).not.toContain("owner@clinic.test");
    expect(metaBody).not.toMatch(/patient|claim|dob|mrn|amount/i);
    expect(gaBody).not.toMatch(/patient|claim|dob|mrn|amount/i);
  });
});