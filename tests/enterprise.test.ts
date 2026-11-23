import { describe, it, expect } from "vitest";
import {
  canReadKey,
  validatedBrand,
  webhookPayload,
  approvedWebhookUrl,
  retryDelay,
} from "../src/lib/enterprise";
import { buildEnterprisePdf } from "../src/lib/enterprise-pdf";
import { renderEmail } from "../src/lib/email-templates";
import { extractText, getDocumentProxy } from "unpdf";
import { Webhook } from "standardwebhooks";
import { requestLogPath } from "../src/lib/request-log-path";
const key = {
  org_id: "practice-a",
  scopes: ["audits:read"],
  expires_at: "2030-01-01T00:00:00Z",
  revoked_at: null,
};
const now = Date.parse("2026-10-29T12:03:00Z");
describe("enterprise tenant boundary", () => {
  it("PDF capability is removed from request logs", () =>
    expect(
      requestLogPath("https://example.org/api/public/v1/pdf/synthetic-ticket?key=never-log"),
    ).toBe("/api/public/v1/pdf/[redacted]"));
  it("key reads its own organization only", () => {
    expect(canReadKey(key, "practice-a", "audits:read", now)).toBe(true);
    expect(canReadKey(key, "practice-b", "audits:read", now)).toBe(false);
  });
  it("key cannot widen its scope", () =>
    expect(canReadKey(key, "practice-a", "reports:read", now)).toBe(false));
  it("revoked key is refused", () =>
    expect(canReadKey({ ...key, revoked_at: "2026-10-29" }, "practice-a", "audits:read", now)).toBe(
      false,
    ));
  it("expiry is exclusive", () =>
    expect(
      canReadKey(
        { ...key, expires_at: new Date(now).toISOString() },
        "practice-a",
        "audits:read",
        now,
      ),
    ).toBe(false));
  it("unverified domain never enters links", () =>
    expect(
      validatedBrand({
        name: "Synthetic partner",
        primary_color: "#111111",
        accent_color: "#F26A21",
        custom_domain: "portal.example.org",
        domain_verified: false,
      })?.custom_domain,
    ).toBeNull());
  it("unreadable header colors are refused", () =>
    expect(
      validatedBrand({ name: "Partner", primary_color: "#FFFFFF", accent_color: "#F26A21" }),
    ).toBeNull());
  it("logos cannot contain arbitrary URL or SVG", () =>
    expect(
      validatedBrand({
        name: "Partner",
        primary_color: "#111111",
        accent_color: "#F26A21",
        logo_data: "data:image/svg+xml,<script/>",
      }),
    ).toBeNull());
  it("webhooks include identifiers only", () => {
    const result = webhookPayload({
      id: "event",
      org_id: "org",
      event: "appeal.updated",
      entity_id: "appeal",
      created_at: "2026-10-29",
      patient_name: "Synthetic patient",
      amount: 25,
    } as Parameters<typeof webhookPayload>[0]);
    expect(result).toEqual({
      id: "event",
      type: "appeal.updated",
      organization_id: "org",
      created_at: "2026-10-29",
      data: { id: "appeal" },
    });
  });
  it("destinations require exact HTTPS allowlist", () => {
    expect(approvedWebhookUrl("https://hooks.example.org/events", ["hooks.example.org"])).toBe(
      true,
    );
    for (const u of [
      "http://hooks.example.org",
      "https://127.0.0.1",
      "https://hooks.example.org@127.0.0.1",
      "https://other.example.org",
      "https://hooks.example.org:8443",
    ])
      expect(approvedWebhookUrl(u, ["hooks.example.org"])).toBe(false);
  });
  it("retries use bounded backoff", () => {
    expect([1, 2, 3, 4, 5, 6].map(retryDelay)).toEqual([60, 120, 240, 480, 960, 1920]);
    expect(retryDelay(100)).toBe(3600);
  });
  it("standard signatures reject changed payloads", () => {
    const secret = btoa(String.fromCharCode(...new Uint8Array(32).fill(7)));
    const w = new Webhook(secret),
      timestamp = new Date(),
      payload = JSON.stringify({ id: "synthetic" }),
      signature = w.sign("event", timestamp, payload);
    const headers = {
      "webhook-id": "event",
      "webhook-timestamp": String(Math.floor(timestamp.getTime() / 1000)),
      "webhook-signature": signature,
    };
    expect(w.verify(payload, headers)).toEqual({ id: "synthetic" });
    expect(() => w.verify("{}", headers)).toThrow();
  });
  it("standard signatures reject expired timestamps and changed event identities", () => {
    const verifier = new Webhook(btoa(String.fromCharCode(...new Uint8Array(32).fill(9))));
    const timestamp = new Date(Date.now() - 600000),
      payload = JSON.stringify({ id: "synthetic-event" });
    const headers = {
      "webhook-id": "synthetic-event",
      "webhook-timestamp": String(Math.floor(timestamp.getTime() / 1000)),
      "webhook-signature": verifier.sign("synthetic-event", timestamp, payload),
    };
    expect(() => verifier.verify(payload, headers)).toThrow();
    const now = new Date();
    expect(() =>
      verifier.verify(payload, {
        "webhook-id": "other-event",
        "webhook-timestamp": String(Math.floor(now.getTime() / 1000)),
        "webhook-signature": verifier.sign("synthetic-event", now, payload),
      }),
    ).toThrow();
  });
  it("partner email escapes branding and retains legal company", () => {
    const email = renderEmail("report_ready", {}, "https://example.org", {
      name: "Synthetic <Partner>",
      primary_color: "#111111",
      accent_color: "#F26A21",
    });
    expect(email.html).not.toContain("Synthetic &lt;Partner&gt;");
    expect(email.text).toContain("UControl Billing");
    expect(email.html).not.toContain("$");
  });
  it("partner PDF uses aggregate amounts unchanged and excludes injected patient fields", async () => {
    const summary = {
      report_id: "r",
      run_id: "run",
      org_id: "org",
      version: 1,
      published_at: "2026-10-29",
      opportunity: 861.02,
      underpayments: 861.02,
      recoverable_denials: 2162.47,
      findings: 130,
      patient_name: "Never include me",
    };
    const bytes = await buildEnterprisePdf(summary, {
      name: "Synthetic Partner",
      primary_color: "#111111",
      accent_color: "#F26A21",
    });
    const { text } = await extractText(await getDocumentProxy(bytes), { mergePages: true });
    expect(text).toContain("Synthetic Partner");
    expect(text).toContain("UControl Billing");
    expect(text).toContain("$861.02");
    expect(text).toContain("$2,162.47");
    expect(text).not.toContain("Never include me");
  });
});
