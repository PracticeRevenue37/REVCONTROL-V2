import { afterEach, describe, expect, it, vi } from "vitest";
import { renderEmail } from "@/lib/email-templates";
import { deliver, emailProvider, providerConfigured, ZEPTOMAIL_DEFAULT_URL } from "../src/backend/fns/email-delivery.server";

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
const message = { to: "revlensucontrolbilling+zepto-20261207@gmail.com", ...renderEmail("report_ready", {}, "https://revcontrolai.com"), template: "report_ready", idempotencyKey: "synthetic-zepto" };
const base = () => { vi.stubEnv("APP_ENV", "production"); vi.stubEnv("EMAIL_PROVIDER", "zeptomail"); vi.stubEnv("LOVABLE_API_KEY", ""); };

describe("ZeptoMail delivery", () => {
  it("is selected only by EMAIL_PROVIDER=zeptomail and fails closed without its key", async () => {
    vi.stubEnv("EMAIL_PROVIDER", ""); vi.stubEnv("ZEPTOMAIL_API_KEY", "synthetic");
    expect(emailProvider()).toBe("managed");
    base();
    expect(emailProvider()).toBe("zeptomail");
    expect(providerConfigured()).toBe(true);
    vi.stubEnv("ZEPTOMAIL_API_KEY", "");
    const f = vi.fn(); vi.stubGlobal("fetch", f);
    expect(await deliver(message)).toEqual({ ok: false, code: "EMAIL_NOT_CONFIGURED" });
    expect(f).not.toHaveBeenCalled();
  });
  it("posts the registered template to the default US endpoint with Zoho-enczapikey auth", async () => {
    base(); vi.stubEnv("ZEPTOMAIL_API_KEY", "synthetic"); vi.stubEnv("ZEPTOMAIL_API_URL", "");
    const f = vi.fn().mockResolvedValue(Response.json({ data: [] }, { status: 201 })); vi.stubGlobal("fetch", f);
    expect(await deliver(message)).toEqual({ ok: true });
    const [url, init] = f.mock.calls[0];
    expect(url).toBe(ZEPTOMAIL_DEFAULT_URL);
    expect(init.headers.Authorization).toBe("Zoho-enczapikey synthetic");
    const body = JSON.parse(init.body);
    expect(body.to).toEqual([{ email_address: { address: message.to } }]);
    expect(body).toMatchObject({ subject: message.subject, htmlbody: message.html, textbody: message.text });
    expect(body.attachments).toBeUndefined();
  });
  it("honours ZEPTOMAIL_API_URL and returns only a fixed code on rejection", async () => {
    base(); vi.stubEnv("ZEPTOMAIL_API_KEY", "synthetic"); vi.stubEnv("ZEPTOMAIL_API_URL", "https://api.zeptomail.eu/v1.1/email");
    const f = vi.fn().mockResolvedValue(new Response(`bad ${message.to}`, { status: 401 })); vi.stubGlobal("fetch", f);
    const r = await deliver(message);
    expect(f.mock.calls[0][0]).toBe("https://api.zeptomail.eu/v1.1/email");
    expect(r).toEqual({ ok: false, code: "PROVIDER_REJECTED_401" });
    expect(JSON.stringify(r)).not.toContain(message.to);
  });
  it("refuses attachments, unregistered content and missing idempotency keys without sending", async () => {
    base(); vi.stubEnv("ZEPTOMAIL_API_KEY", "synthetic");
    const f = vi.fn(); vi.stubGlobal("fetch", f);
    expect(await deliver({ ...message, attachments: [{ filename: "a.pdf", contentBase64: "AA==", contentType: "application/pdf" }] })).toEqual({ ok: false, code: "EMAIL_ATTACHMENTS_FORBIDDEN" });
    expect(await deliver({ ...message, html: message.html + "x" })).toEqual({ ok: false, code: "EMAIL_CONTENT_INVALID" });
    expect(await deliver({ ...message, idempotencyKey: undefined })).toEqual({ ok: false, code: "EMAIL_TEMPLATE_REQUIRED" });
    expect(f).not.toHaveBeenCalled();
  });
});
