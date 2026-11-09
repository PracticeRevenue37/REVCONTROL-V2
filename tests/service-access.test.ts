import { beforeEach, describe, expect, it, vi } from "vitest";
const f = vi.hoisted(() => ({ getUser: vi.fn(), claims: vi.fn(), rpc: vi.fn() }));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({ auth: { getUser: f.getUser, getClaims: f.claims }, rpc: f.rpc }),
}));
const { sensitiveServiceGuard } = await import("../src/backend/fns/_shared/security.server");
const services = [
  "claim-scrubber",
  "get-download-url",
  "manage-users",
  "parse-file",
  "chart-review",
  "audit-action",
  "start-audit",
  "tier2",
  "crm-sync",
  "baa-download",
  "email-test",
  "daily-jobs",
  "refresh-reference",
  "send-email",
  "run-audit",
];
const req = (token?: string) =>
  new Request("https://example.test/api/public/fn/test", {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
let role = "practice_owner";
beforeEach(() => {
  vi.clearAllMocks();
  role = "practice_owner";
  f.getUser.mockResolvedValue({ data: { user: { id: "synthetic-user" } }, error: null });
  f.claims.mockResolvedValue({
    data: { claims: { session_id: "synthetic-session", aal: "aal2" } },
  });
  f.rpc.mockImplementation(async (name: string) => ({
    data: name === "my_context" ? { role, org_id: "synthetic-org" } : true,
    error: null,
  }));
  vi.stubEnv("SUPABASE_URL", "https://example.test");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_synthetic");
});
describe("every private registered service requires a verified session", () => {
  for (const name of services) {
    it(`${name}: rejects missing session`, async () => {
      expect((await sensitiveServiceGuard(name, req()))?.status).toBe(401);
      expect(f.getUser).not.toHaveBeenCalled();
    });
    it(`${name}: rejects invalid token`, async () => {
      f.getUser.mockResolvedValue({ data: { user: null }, error: { code: "invalid" } });
      expect((await sensitiveServiceGuard(name, req("invalid")))?.status).toBe(401);
    });
    it(`${name}: rejects revoked session`, async () => {
      f.rpc.mockImplementation(async (n: string) => ({
        data: n === "security_session_valid" ? false : { role, org_id: "synthetic-org" },
      }));
      expect((await sensitiveServiceGuard(name, req("synthetic")))?.status).toBe(401);
    });
  }
});
describe("service roles", () => {
  for (const name of ["email-test", "daily-jobs", "refresh-reference", "send-email"]) {
    it(`${name}: denies practice user`, async () => {
      expect((await sensitiveServiceGuard(name, req("synthetic")))?.status).toBe(403);
    });
    it(`${name}: permits verified admin to reach its action checks`, async () => {
      role = "admin";
      expect(await sensitiveServiceGuard(name, req("synthetic"))).toBeNull();
    });
  }
  it("run-audit denies even admin browser sessions", async () => {
    role = "admin";
    expect((await sensitiveServiceGuard("run-audit", req("synthetic")))?.status).toBe(403);
  });
  it("BAA download denies practice members", async () => {
    role = "practice_member";
    expect((await sensitiveServiceGuard("baa-download", req("synthetic")))?.status).toBe(403);
  });
  it("start-audit denies practice members", async () => {
    role = "practice_member";
    expect((await sensitiveServiceGuard("start-audit", req("synthetic")))?.status).toBe(403);
  });
  for (const name of ["get-download-url", "manage-users"])
    it(`${name}: requires recent verification`, async () => {
      f.rpc.mockImplementation(async (n: string) => ({
        data: n === "my_context" ? { role, org_id: "synthetic-org" } : true,
        error: n === "security_require_step_up" ? { code: "expired" } : null,
      }));
      expect((await sensitiveServiceGuard(name, req("synthetic")))?.status).toBe(403);
    });
  it("staff cannot use aal1 while two-step sign-in is required", async () => {
    role = "admin";
    f.claims.mockResolvedValue({
      data: { claims: { session_id: "synthetic-session", aal: "aal1" } },
    });
    expect((await sensitiveServiceGuard("email-test", req("synthetic")))?.status).toBe(401);
  });
  it("staff can use aal1 only when server context explicitly turns staff MFA off", async () => {
    role = "admin";
    f.claims.mockResolvedValue({
      data: { claims: { session_id: "synthetic-session", aal: "aal1" } },
    });
    f.rpc.mockImplementation(async (n: string) => ({
      data: n === "my_context" ? { role, mfa_required: false } : true,
      error: null,
    }));
    expect(await sensitiveServiceGuard("email-test", req("synthetic"))).toBeNull();
  });
  it("server-only audit worker credential keeps its intended access", async () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "synthetic-worker");
    expect(await sensitiveServiceGuard("run-audit", req("synthetic-worker"))).toBeNull();
    expect(f.getUser).not.toHaveBeenCalled();
  });
  it("worker credential cannot bypass owner BAA checks", async () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "synthetic-worker");
    f.getUser.mockResolvedValue({ data: { user: null }, error: { code: "invalid" } });
    expect((await sensitiveServiceGuard("baa-download", req("synthetic-worker")))?.status).toBe(
      401,
    );
  });
});
