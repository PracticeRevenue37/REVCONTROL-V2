import { afterEach, describe, expect, it, vi } from "vitest";
import { renderEmail } from "@/lib/email-templates";
import { deliver, emailProvider, providerConfigured, replyTo } from "../src/backend/fns/email-delivery.server";

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
const message = { to: "revlensucontrolbilling+paubox-20261120@gmail.com", ...renderEmail("report_ready", {}, "https://revcontrolai.com"), template: "report_ready", idempotencyKey: "synthetic-paubox" };

describe("Paubox delivery and safe activation", () => {
  it("defaults to managed when unset and selects Paubox only when EMAIL_PROVIDER=paubox without silent fallback", async () => {
    vi.stubEnv("EMAIL_PROVIDER", "");
    vi.stubEnv("PAUBOX_API_KEY", "synthetic");
    vi.stubEnv("LOVABLE_API_KEY", "");
    expect(emailProvider()).toBe("managed");

    vi.stubEnv("EMAIL_PROVIDER", "paubox");
    expect(emailProvider()).toBe("paubox");
    expect(providerConfigured()).toBe(true);

    vi.stubEnv("PAUBOX_API_KEY", "");
    expect(emailProvider()).toBe("paubox");
    expect(providerConfigured()).toBe(false);
    vi.stubEnv("APP_ENV", "production");
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    expect(await deliver(message)).toEqual({ ok: false, code: "EMAIL_NOT_CONFIGURED" });
    expect(fetchSpy).not.toHaveBeenCalled();
  });
  it("uses the requested sender and reply-to and preserves text, HTML and attachments", async () => {
    vi.stubEnv("APP_ENV", "production");
    vi.stubEnv("EMAIL_PROVIDER", "gmail");
    vi.stubEnv("PAUBOX_API_KEY", "synthetic");
    const fetch = vi.fn().mockResolvedValue(Response.json({ data: "Service OK", sourceTrackingId: "synthetic" }));
    vi.stubGlobal("fetch", fetch);
    expect(await deliver(message, "paubox")).toEqual({ ok: true });
    const call = fetch.mock.calls[0];
    expect(call?.[0]).toBe("https://api.paubox.com/v1/email/messages");
    const payload = JSON.parse(call?.[1].body ?? "{}").data.message;
    expect(payload.headers.from).toBe("RevControl <info@revcontrolai.com>");
    expect(payload.headers["reply-to"]).toBe("info@revcontrolai.com");
    expect(replyTo()).toBe("info@revcontrolai.com");
    expect(payload.recipients).toEqual([message.to]);
    expect(payload.content).toEqual({ "text/plain": message.text, "text/html": message.html });
    expect(payload.attachments).toEqual([]);
  });
  it.each(["revlensucontrolbilling@gmail.com", "other+test@gmail.com", "revlensucontrolbilling+test@gmail.com\r\nBcc: other@gmail.com"])("refuses unapproved Paubox test recipient %s without sending", async (to) => {
    const fetch = vi.fn(); vi.stubGlobal("fetch", fetch);
    expect(await deliver({ ...message, to }, "paubox")).toEqual({ ok: false, code: "TEST_RECIPIENT_NOT_ALLOWED" });
    expect(fetch).not.toHaveBeenCalled();
  });
  it("does not retry an uncertain Paubox send through Gmail", async () => {
    vi.stubEnv("APP_ENV", "production"); vi.stubEnv("PAUBOX_API_KEY", "synthetic");
    const fetch = vi.fn().mockRejectedValue(new Error("synthetic")); vi.stubGlobal("fetch", fetch);
    expect(await deliver(message, "paubox")).toEqual({ ok: false, code: "PROVIDER_UNAVAILABLE" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("rejects a 200 response without Paubox acceptance evidence", async () => {
    vi.stubEnv("APP_ENV", "production"); vi.stubEnv("PAUBOX_API_KEY", "synthetic");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ errors: ["synthetic"] })));
    expect(await deliver(message, "paubox")).toEqual({ ok: false, code: "PAUBOX_ACCEPTANCE_INVALID" });
  });
});