import { renderEmail } from "@/lib/email-templates";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  deliver,
  emailProvider,
  fromAddress,
  gmailRaw,
  providerConfigured,
} from "../src/backend/fns/email-delivery.server";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
const message = { to: "synthetic@example.test", ...renderEmail("report_ready", {}, "https://revcontrolai.com"), template: "report_ready", idempotencyKey: "synthetic-gmail" };

describe("Gmail professional email delivery", () => {
  it("uses the requested Gmail sender and requires linked credentials", () => {
    vi.stubEnv("EMAIL_PROVIDER", "gmail");
    vi.stubEnv("EMAIL_GMAIL_FALLBACK_ENABLED", "true");
    vi.stubEnv("EMAIL_FROM_ADDRESS", "revlensucontrolbilling@gmail.com");
    vi.stubEnv("EMAIL_FROM_NAME", "REVLENS by UControl Billing");
    vi.stubEnv("GOOGLE_MAIL_API_KEY", "");
    expect(emailProvider()).toBe("gmail");
    expect(fromAddress()).toBe("RevControl <noreply@revcontrolai.com>");
    expect(providerConfigured()).toBe(false);
  });
  it("keeps both professional template formats and the BAA attachment in MIME", () => {
    const raw = gmailRaw(
      message,
      "REVLENS <revlensucontrolbilling@gmail.com>",
      "revlensucontrolbilling@gmail.com",
    );
    expect(raw).toMatch(/^[A-Za-z0-9_-]+$/);
    const mime = Buffer.from(raw, "base64url").toString("utf8");
    expect(mime).toContain("To: synthetic@example.test");
    expect(mime).toContain("Content-Type: text/plain; charset=UTF-8");
    expect(mime).toContain("Content-Type: text/html; charset=UTF-8");
    expect(mime).not.toContain("Content-Disposition: attachment");
    const encoded = mime.match(/Subject: =\?UTF-8\?B\?([^?]+)/)?.[1];
    expect(Buffer.from(encoded ?? "", "base64").toString("utf8")).toBe(message.subject);
  });
  it("rejects recipient header injection", () => {
    expect(() =>
      gmailRaw(
        { ...message, to: "synthetic@example.test\r\nBcc: other@example.test" },
        "sender@example.test",
        "reply@example.test",
      ),
    ).toThrow("INVALID_EMAIL_HEADER");
  });
  it("sends through Gmail without changing the professional template", async () => {
    vi.stubEnv("APP_ENV", "production");
    vi.stubEnv("EMAIL_PROVIDER", "gmail");
    vi.stubEnv("EMAIL_GMAIL_FALLBACK_ENABLED", "true");
    vi.stubEnv("GOOGLE_MAIL_API_KEY", "synthetic-key");
    vi.stubEnv("LOVABLE_API_KEY", "synthetic-gateway");
    const fetch = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    expect(await deliver(message)).toEqual({ ok: true });
    expect(fetch.mock.calls[0]?.[0]).toBe(
      "https://connector-gateway.lovable.dev/google_mail/gmail/v1/users/me/messages/send",
    );
    expect(JSON.parse(fetch.mock.calls[0]?.[1].body).raw).toMatch(/^[A-Za-z0-9_-]+$/);
  });
  it("keeps provider rejections as fixed codes", async () => {
    vi.stubEnv("APP_ENV", "production");
    vi.stubEnv("EMAIL_PROVIDER", "gmail");
    vi.stubEnv("EMAIL_GMAIL_FALLBACK_ENABLED", "true");
    vi.stubEnv("GOOGLE_MAIL_API_KEY", "synthetic-key");
    vi.stubEnv("LOVABLE_API_KEY", "synthetic-gateway");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("private provider details", { status: 403 })),
    );
    expect(await deliver(message)).toEqual({ ok: false, code: "PROVIDER_REJECTED_403" });
  });
  it("never enables the standby Gmail sender by legacy provider setting alone", () => {
    vi.stubEnv("EMAIL_PROVIDER", "gmail");
    vi.stubEnv("EMAIL_GMAIL_FALLBACK_ENABLED", "");
    expect(emailProvider()).toBe("managed");
  });
});
