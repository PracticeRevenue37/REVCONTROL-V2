import { beforeEach, describe, expect, it, vi } from "vitest";
const f = vi.hoisted(() => ({
  role: true,
  session: true,
  flag: false,
  aal: "aal2",
  logOk: true,
  probe: vi.fn(),
  summary: vi.fn(),
  insert: vi.fn(),
  fetch: vi.fn(),
}));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    auth: {
      getUser: async () => ({ data: { user: { id: "synthetic-admin" } } }),
      getClaims: async () => ({ data: { claims: { aal: f.aal } } }),
      admin: {
        mfa: {
          listFactors: async () => ({
            data: {
              factors: [{ id: "synthetic-factor", status: "verified", factor_type: "totp" }],
            },
          }),
        },
      },
    },
    rpc: async (name: string) => ({
      data: (
        {
          is_admin: f.role,
          staff_mfa_required: true,
          security_session_valid: f.session,
          feature_enabled: f.flag,
        } as Record<string, unknown>
      )[name],
    }),
    from: () => ({ insert: f.insert }),
  }),
}));
vi.mock("../src/backend/fns/chart-review.server", () => ({ aiPreflight: f.probe, aiSummaryProbe: f.summary }));
vi.mock("../src/backend/fns/_shared/ai-models", () => ({
  activePrompt: async () => ({ model: "claude-sonnet-5-5" }),
}));
import { handleAdminControl } from "../src/backend/fns/admin-control.server";
const request = (code = "123456") =>
  new Request("http://localhost/api/public/admin-control", {
    method: "POST",
    headers: { Authorization: "Bearer synthetic-session" },
    body: JSON.stringify({ action: "ai_test", code }),
  });
beforeEach(() => {
  vi.stubEnv("SUPABASE_URL", "http://synthetic-backend");
  vi.stubEnv("SUPABASE_ANON_KEY", "synthetic-public");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "synthetic-service");
  f.role = true;
  f.session = true;
  f.flag = false;
  f.aal = "aal2";
  f.probe.mockReset().mockResolvedValue({ ok: true, code: "OK" });
  f.summary.mockReset().mockResolvedValue({ ok: false, code: "SUMMARY_NO_TOOL" });
  f.insert.mockReset().mockResolvedValue({ error: null });
  f.fetch
    .mockReset()
    .mockImplementation(
      async (url: string) =>
        new Response(
          JSON.stringify(url.endsWith("/challenge") ? { id: "synthetic-challenge" } : {}),
        ),
    );
  vi.stubGlobal("fetch", f.fetch);
});
describe("admin Claude probe safeguards", () => {
  it("denies non-admins before any AI call", async () => {
    f.role = false;
    expect((await handleAdminControl(request())).status).toBe(403);
    expect(f.probe).not.toHaveBeenCalled();
  });
  it("denies invalid sessions before any AI call", async () => {
    f.session = false;
    expect((await handleAdminControl(request())).status).toBe(401);
    expect(f.probe).not.toHaveBeenCalled();
  });
  it("denies staff without two-step sign-in", async () => {
    f.aal = "aal1";
    expect((await handleAdminControl(request())).status).toBe(403);
    expect(f.probe).not.toHaveBeenCalled();
  });
  it("treats an absent/OFF switch as OFF", async () => {
    expect((await handleAdminControl(request())).status).toBe(403);
    expect(f.fetch).not.toHaveBeenCalled();
    expect(f.probe).not.toHaveBeenCalled();
  });
  it("requires a fresh six-digit code", async () => {
    f.flag = true;
    expect((await handleAdminControl(request("bad"))).status).toBe(400);
    expect(f.probe).not.toHaveBeenCalled();
  });
  it("refuses an unaccepted authenticator code", async () => {
    f.flag = true;
    f.fetch.mockResolvedValue(new Response("{}", { status: 403 }));
    expect((await handleAdminControl(request())).status).toBe(403);
    expect(f.probe).not.toHaveBeenCalled();
  });
  it("fails closed if the requested-action audit log cannot be written", async () => {
    f.flag = true;
    f.insert.mockResolvedValue({ error: {} });
    expect((await handleAdminControl(request())).status).toBe(503);
    expect(f.probe).not.toHaveBeenCalled();
  });
  it("logs actor/result without clearing run health or retry back-off", async () => {
    f.flag = true;
    const result = await handleAdminControl(request());
    expect(await result.json()).toMatchObject({ ok: true, code: "OK" });
    expect(f.probe).toHaveBeenCalledTimes(1);
    expect(f.insert.mock.calls.map((c) => c[0])).toEqual([
      {
        actor_id: "synthetic-admin",
        action: "admin_control_requested:ai_test",
        entity: "admin_control",
      },
      {
        actor_id: "synthetic-admin",
        action: "admin_ai_connection_test:OK",
        entity: "admin_control",
      },
      {
        actor_id: "synthetic-admin",
        action: "admin_ai_summary_test:SUMMARY_NO_TOOL",
        entity: "admin_control",
      },
    ]);
  });
  it("shows the summary result code and skips the summary call when the ping fails", async () => {
    f.flag = true;
    const body = await (await handleAdminControl(request())).json();
    expect(body.summary).toMatchObject({ ok: false, code: "SUMMARY_NO_TOOL" });
    expect(body.summary.message).toContain("SUMMARY_NO_TOOL");
    f.probe.mockResolvedValue({ ok: false, code: "HTTP_401" });
    const failed = await (await handleAdminControl(request())).json();
    expect(failed.summary).toBeNull();
    expect(f.summary).toHaveBeenCalledTimes(1);
  });
});
