import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderEmail } from "@/lib/email-templates";
import { deliver, emailProvider, providerConfigured } from "../src/backend/fns/email-delivery.server";
import { resetGraphToken } from "../src/backend/fns/_shared/microsoft-graph.server";

const SECRETS = {
  MS_TENANT_ID: "11111111-1111-4111-8111-111111111111",
  MS_CLIENT_ID: "22222222-2222-4222-8222-222222222222",
  MS_CLIENT_SECRET: "synthetic-secret-value",
  MS_SENDER_ADDRESS: "info@revcontrolai.com",
} as const;
const message = { to: "revlensucontrolbilling+ms-20261214@gmail.com", ...renderEmail("report_ready", {}, "https://revcontrolai.com"), template: "report_ready", idempotencyKey: "synthetic-ms" };
const base = () => {
  vi.stubEnv("APP_ENV", "production"); vi.stubEnv("EMAIL_PROVIDER", "microsoft"); vi.stubEnv("LOVABLE_API_KEY", "");
  for (const [k, v] of Object.entries(SECRETS)) vi.stubEnv(k, v);
};
const token = (expires_in = 3600, access_token = "tok-1") => Response.json({ access_token, expires_in });
const accepted = () => new Response(null, { status: 202 });
const isToken = (call: unknown[]) => String(call[0]).includes("login.microsoftonline.com");

beforeEach(() => resetGraphToken());
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe("Microsoft 365 delivery", () => {
  it("is selected only by EMAIL_PROVIDER=microsoft", () => {
    base(); vi.stubEnv("EMAIL_PROVIDER", "");
    expect(emailProvider()).toBe("managed");
    vi.stubEnv("EMAIL_PROVIDER", "microsoft");
    expect(emailProvider()).toBe("microsoft");
    expect(providerConfigured()).toBe(true);
  });
  it.each(Object.keys(SECRETS))("fails closed without %s and makes no network call", async (name) => {
    base(); vi.stubEnv(name, "");
    const f = vi.fn(); vi.stubGlobal("fetch", f);
    expect(providerConfigured()).toBe(false);
    expect(await deliver(message)).toEqual({ ok: false, code: "EMAIL_NOT_CONFIGURED" });
    expect(f).not.toHaveBeenCalled();
  });
  it("gets a client-credentials token, sends as the mailbox and logs nothing sensitive", async () => {
    base();
    const logs = [vi.spyOn(console, "log").mockImplementation(() => {}), vi.spyOn(console, "error").mockImplementation(() => {}), vi.spyOn(console, "warn").mockImplementation(() => {})];
    const f = vi.fn().mockResolvedValueOnce(token()).mockResolvedValueOnce(accepted()); vi.stubGlobal("fetch", f);
    expect(await deliver(message)).toEqual({ ok: true });
    const [tokenUrl, tokenInit] = f.mock.calls[0] as [string, RequestInit];
    expect(tokenUrl).toBe(`https://login.microsoftonline.com/${SECRETS.MS_TENANT_ID}/oauth2/v2.0/token`);
    const form = new URLSearchParams(String(tokenInit.body));
    expect(Object.fromEntries(form)).toEqual({ grant_type: "client_credentials", client_id: SECRETS.MS_CLIENT_ID, client_secret: SECRETS.MS_CLIENT_SECRET, scope: "https://graph.microsoft.com/.default" });
    const [url, init] = f.mock.calls[1] as [string, RequestInit & { headers: Record<string, string> }];
    expect(url).toBe("https://graph.microsoft.com/v1.0/users/info%40revcontrolai.com/sendMail");
    expect(init.headers["Authorization"]).toBe("Bearer tok-1");
    expect(JSON.parse(String(init.body))).toEqual({
      message: { subject: message.subject, body: { contentType: "HTML", content: message.html }, toRecipients: [{ emailAddress: { address: message.to } }], replyTo: [{ emailAddress: { address: "info@revcontrolai.com" } }] },
      saveToSentItems: false,
    });
    const logged = JSON.stringify(logs.flatMap((l) => l.mock.calls));
    for (const secret of [SECRETS.MS_CLIENT_SECRET, "tok-1", message.to, message.subject]) expect(logged).not.toContain(secret);
  });
  it("reuses the token until shortly before expiry, then requests a new one", async () => {
    base(); vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-12-14T08:00:00Z"));
    const f = vi.fn(async (url: string) => (String(url).includes("login.") ? token(3600) : accepted())); vi.stubGlobal("fetch", f);
    expect(await deliver(message)).toEqual({ ok: true });
    expect(await deliver(message)).toEqual({ ok: true });
    expect(f.mock.calls.filter(isToken)).toHaveLength(1);
    vi.setSystemTime(new Date("2026-12-14T08:59:30Z")); // inside the 60-second safety margin
    expect(await deliver(message)).toEqual({ ok: true });
    expect(f.mock.calls.filter(isToken)).toHaveLength(2);
  });
  it("drops a rejected token and retries exactly once", async () => {
    base();
    const f = vi.fn().mockResolvedValueOnce(token(3600, "old")).mockResolvedValueOnce(new Response("x", { status: 401 }))
      .mockResolvedValueOnce(token(3600, "new")).mockResolvedValueOnce(accepted()); vi.stubGlobal("fetch", f);
    expect(await deliver(message)).toEqual({ ok: true });
    expect((f.mock.calls[3]?.[1] as { headers: Record<string, string> }).headers["Authorization"]).toBe("Bearer new");
    resetGraphToken();
    const g = vi.fn(async (url: string) => (String(url).includes("login.") ? token() : new Response("x", { status: 401 }))); vi.stubGlobal("fetch", g);
    expect(await deliver(message)).toEqual({ ok: false, code: "PROVIDER_REJECTED_401" });
    expect(g).toHaveBeenCalledTimes(4);
  });
  it("returns only fixed codes when the token or the send is refused or the network fails", async () => {
    base();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(`bad ${SECRETS.MS_CLIENT_SECRET}`, { status: 400 })));
    expect(await deliver(message)).toEqual({ ok: false, code: "EMAIL_TOKEN_FAILED" });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(token()).mockResolvedValueOnce(new Response(`denied ${message.to}`, { status: 403 })));
    const r = await deliver(message);
    expect(r).toEqual({ ok: false, code: "PROVIDER_REJECTED_403" });
    expect(JSON.stringify(r)).not.toContain(message.to);
    resetGraphToken();
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error(`boom ${SECRETS.MS_CLIENT_SECRET}`)));
    expect(await deliver(message)).toEqual({ ok: false, code: "PROVIDER_UNAVAILABLE" });
  });
  it("refuses attachments, unregistered content and missing idempotency keys without sending", async () => {
    base();
    const f = vi.fn(); vi.stubGlobal("fetch", f);
    expect(await deliver({ ...message, attachments: [{ filename: "a.pdf", contentBase64: "AA==", contentType: "application/pdf" }] })).toEqual({ ok: false, code: "EMAIL_ATTACHMENTS_FORBIDDEN" });
    expect(await deliver({ ...message, html: message.html + "x" })).toEqual({ ok: false, code: "EMAIL_CONTENT_INVALID" });
    expect(await deliver({ ...message, idempotencyKey: undefined })).toEqual({ ok: false, code: "EMAIL_TEMPLATE_REQUIRED" });
    expect(f).not.toHaveBeenCalled();
  });
});
