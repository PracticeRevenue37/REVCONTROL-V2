import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Webhook } from "standardwebhooks";
import { authEmailLink, handleAuthEmailHook } from "../src/backend/fns/auth-email-hook.server";
import { resetGraphToken } from "../src/backend/fns/_shared/microsoft-graph.server";
import { AUTH_NOTICES } from "@/lib/email-templates/auth-notice";

const KEY = btoa("synthetic-hook-signing-key-000000");
const SUPABASE = "https://synthetic-project.supabase.co";
const USER = "owner@clinic.test", NEXT = "new-owner@clinic.test";

function request(payload: unknown, opts: { key?: string; at?: Date; signature?: string } = {}) {
  const body = JSON.stringify(payload), id = "msg_synthetic", at = opts.at ?? new Date();
  return new Request("https://app.test/api/public/auth-email-hook", {
    method: "POST",
    body,
    headers: {
      "webhook-id": id,
      "webhook-timestamp": String(Math.floor(at.getTime() / 1000)),
      "webhook-signature": opts.signature ?? new Webhook(opts.key ?? KEY).sign(id, at, body),
    },
  });
}
const payload = (type: string, extra: Record<string, unknown> = {}, user: Record<string, unknown> = {}) => ({
  user: { email: USER, ...user },
  email_data: { email_action_type: type, token: "12345678", token_hash: "hash-current", redirect_to: "https://revcontrolai.lovable.app/app/onboarding", site_url: "https://revcontrolai.lovable.app", ...extra },
});
let fetchMock: ReturnType<typeof vi.fn>;
const sends = () =>
  fetchMock.mock.calls.filter((c) => String(c[0]).includes("graph.microsoft.com")).map((c) => {
    const m = JSON.parse(String((c[1] as RequestInit).body)).message;
    return { to: m.toRecipients[0].emailAddress.address as string, subject: m.subject as string, html: m.body.content as string };
  });

beforeEach(() => {
  resetGraphToken();
  vi.stubEnv("APP_ENV", "production"); vi.stubEnv("SUPABASE_URL", SUPABASE);
  vi.stubEnv("SEND_EMAIL_HOOK_SECRET", `v1,whsec_${KEY}`);
  vi.stubEnv("MS_TENANT_ID", "11111111-1111-4111-8111-111111111111"); vi.stubEnv("MS_CLIENT_ID", "22222222-2222-4222-8222-222222222222");
  vi.stubEnv("MS_CLIENT_SECRET", "synthetic-secret-value"); vi.stubEnv("MS_SENDER_ADDRESS", "info@revcontrolai.com");
  fetchMock = vi.fn(async (url: string) => String(url).includes("login.") ? Response.json({ access_token: "tok", expires_in: 3600 }) : new Response(null, { status: 202 }));
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "log").mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("auth email hook", () => {
  it("builds the Supabase verify link from token_hash, type and redirect_to", () => {
    const url = new URL(authEmailLink(`${SUPABASE}/`, "h+1", "recovery", "https://a.test/reset-password?x=1"));
    expect(url.origin + url.pathname).toBe(`${SUPABASE}/auth/v1/verify`);
    expect(Object.fromEntries(url.searchParams)).toEqual({ token: "h+1", type: "recovery", redirect_to: "https://a.test/reset-password?x=1" });
    expect(() => authEmailLink("http://insecure.test", "h", "signup")).toThrow();
  });
  it.each([
    ["signup", "signup"], ["invite", "invite"], ["magiclink", "magic-link"], ["recovery", "recovery"],
  ] as const)("sends the %s template with its link through Microsoft 365", async (type, notice) => {
    const res = await handleAuthEmailHook(request(payload(type)));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({});
    const [mail] = sends();
    expect(sends()).toHaveLength(1);
    expect(mail?.to).toBe(USER);
    expect(mail?.subject).toBe(AUTH_NOTICES[notice][0]);
    const link = `${SUPABASE}/auth/v1/verify?token=hash-current&amp;type=${type}&amp;redirect_to=${encodeURIComponent("https://revcontrolai.lovable.app/app/onboarding").replace(/&/g, "&amp;")}`;
    expect(mail?.html).toContain(link);
  });
  it("sends email-change links to the right addresses", async () => {
    await handleAuthEmailHook(request(payload("email_change", { token_hash_new: "hash-for-current" }, { new_email: NEXT })));
    const both = sends();
    expect(both.map((m) => m.to)).toEqual([USER, NEXT]);
    expect(both[0]?.html).toContain("token=hash-for-current&amp;type=email_change");
    expect(both[1]?.html).toContain("token=hash-current&amp;type=email_change");
    fetchMock.mockClear();
    await handleAuthEmailHook(request(payload("email_change", {}, { new_email: NEXT })));
    expect(sends().map((m) => m.to)).toEqual([NEXT]);
    fetchMock.mockClear();
    expect((await handleAuthEmailHook(request(payload("email_change")))).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("sends the verification code without a verify link", async () => {
    expect((await handleAuthEmailHook(request(payload("reauthentication")))).status).toBe(200);
    const [mail] = sends();
    expect(mail?.html).toContain("12345678");
    expect(mail?.html).not.toContain("/auth/v1/verify");
  });
  it("rejects a wrong signature, a stale timestamp, a missing secret and an unknown type without sending", async () => {
    const other = btoa("another-signing-key-0000000000000");
    expect((await handleAuthEmailHook(request(payload("signup"), { key: other }))).status).toBe(401);
    expect((await handleAuthEmailHook(request(payload("signup"), { signature: "v1,AAAA" }))).status).toBe(401);
    expect((await handleAuthEmailHook(request(payload("signup"), { at: new Date(Date.now() - 3600_000) }))).status).toBe(401);
    expect((await handleAuthEmailHook(request(payload("phone_change")))).status).toBe(400);
    vi.stubEnv("SEND_EMAIL_HOOK_SECRET", "");
    expect((await handleAuthEmailHook(request(payload("signup")))).status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("returns the hook error shape with a fixed code and logs no address, link or token", async () => {
    fetchMock.mockImplementation(async (url: string) => String(url).includes("login.") ? Response.json({ access_token: "tok", expires_in: 3600 }) : new Response(`no ${USER}`, { status: 403 }));
    const res = await handleAuthEmailHook(request(payload("recovery")));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: { http_code: 500, message: "PROVIDER_REJECTED_403" } });
    const logged = JSON.stringify((console.log as unknown as ReturnType<typeof vi.fn>).mock.calls);
    expect(logged).toContain("PROVIDER_REJECTED_403");
    for (const secret of [USER, "hash-current", "12345678", "tok"]) expect(logged).not.toContain(secret);
  });
  it("outside production sends only to allow-listed addresses", async () => {
    vi.stubEnv("APP_ENV", "staging"); vi.stubEnv("STAGING_EMAIL_ALLOWLIST", "");
    expect((await handleAuthEmailHook(request(payload("signup")))).status).toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();
    vi.stubEnv("STAGING_EMAIL_ALLOWLIST", "@clinic.test");
    await handleAuthEmailHook(request(payload("signup")));
    expect(sends()).toHaveLength(1);
  });
});
