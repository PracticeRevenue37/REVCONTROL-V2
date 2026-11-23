import { beforeEach, describe, expect, it, vi } from "vitest";
const f = vi.hoisted(() => ({
  auth: vi.fn(),
  rpc: vi.fn(),
  from: vi.fn(),
  list: vi.fn(),
  remove: vi.fn(),
  queue: vi.fn(),
  clearApproval: vi.fn(),
}));
vi.mock("../src/backend/fns/_shared/security.server", () => ({
  authenticatedSecurity: f.auth,
  securityClient: vi.fn(),
  securityHash: vi.fn(),
  takeRate: vi.fn(),
  safeSecurityError: (s = 403) => Response.json({ error: "Denied" }, { status: s }),
}));
vi.mock("../src/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: f.from,
    rpc: f.queue,
    auth: {
      admin: {
        mfa: { listFactors: f.list, deleteFactor: f.remove },
        getUserById: async () => ({ data: { user: { email: "test@example.test" } } }),
      },
    },
  },
}));
const { handleMfa } = await import("../src/backend/fns/mfa.server");
const target = "22222222-2222-4222-8222-222222222222";
const request = () =>
  new Request("https://example.test/api/public/mfa", {
    method: "POST",
    body: JSON.stringify({ action: "admin_reset", user_id: target }),
  });
let failure = "";
beforeEach(() => {
  vi.clearAllMocks();
  failure = "";
  f.clearApproval.mockResolvedValue({ error: null });
  f.rpc.mockImplementation(async (n: string) => ({
    data: true,
    error: n === failure ? { code: "failure" } : null,
  }));
  f.auth.mockResolvedValue({
    user: { id: "11111111-1111-4111-8111-111111111111" },
    db: { rpc: f.rpc },
  });
  f.list.mockResolvedValue({ data: { factors: [{ id: "factor" }] }, error: null });
  f.remove.mockResolvedValue({ error: null });
  f.queue.mockImplementation(async (n: string) => ({
    data: 2,
    error: n === failure ? { code: "failure" } : null,
  }));
  f.from.mockImplementation((table: string) => {
    const result = async () => ({
      data: { org_id: "synthetic-org" },
      error: table === failure ? { code: "failure" } : null,
    });
    const chain = {
      select: () => chain,
      eq: () => chain,
      maybeSingle: result,
      delete: () => {
        if (table === "mfa_reset_approvals") {
          return { eq: f.clearApproval };
        }
        return chain;
      },
      upsert: result,
      insert: result,
      then: (resolve: (v: unknown) => unknown) => result().then(resolve),
    };
    return chain;
  });
});
describe("admin reset access and fail-closed cleanup", () => {
  it("rejects anonymous before factor changes", async () => {
    f.auth.mockResolvedValue(null);
    expect((await handleMfa(request())).status).toBe(401);
    expect(f.remove).not.toHaveBeenCalled();
  });
  it("rejects non-admin", async () => {
    f.rpc.mockResolvedValue({ data: false });
    expect((await handleMfa(request())).status).toBe(403);
    expect(f.remove).not.toHaveBeenCalled();
  });
  it("rejects expired step-up", async () => {
    failure = "security_require_step_up";
    expect((await handleMfa(request())).status).toBe(403);
    expect(f.remove).not.toHaveBeenCalled();
  });
  it("requires reset approval before deleting factors", async () => {
    failure = "mfa_reset_approvals";
    expect((await handleMfa(request())).status).toBe(503);
    expect(f.remove).not.toHaveBeenCalled();
  });
  for (const table of ["mfa_recovery_codes", "mfa_pending_setups", "staff_mfa_state"])
    it(`does not report success when ${table} cleanup fails`, async () => {
      failure = table;
      expect((await handleMfa(request())).status).toBe(503);
      expect(f.queue).not.toHaveBeenCalledWith("queue_email", expect.anything());
    });
  it("does not report success when session termination fails", async () => {
    failure = "mfa_end_all_sessions";
    expect((await handleMfa(request())).status).toBe(503);
    expect(f.queue).not.toHaveBeenCalledWith("queue_email", expect.anything());
  });
  it("clears temporary approval when factor reset fails", async () => {
    f.remove.mockResolvedValue({ error: { code: "SYNTHETIC_RESET_FAILURE" } });
    expect((await handleMfa(request())).status).toBe(503);
    expect(f.clearApproval).toHaveBeenCalledWith("user_id", target);
    expect(f.queue).not.toHaveBeenCalledWith("mfa_end_all_sessions", expect.anything());
  });
  it("fails closed when approval cleanup returns an error", async () => {
    f.clearApproval.mockResolvedValue({ error: { code: "SYNTHETIC_CLEANUP_FAILURE" } });
    expect((await handleMfa(request())).status).toBe(503);
    expect(f.queue).not.toHaveBeenCalledWith("mfa_end_all_sessions", expect.anything());
  });
  it("handles a rejected cleanup request without reporting reset success", async () => {
    f.clearApproval.mockRejectedValue(new Error("SYNTHETIC_CLEANUP_FAILURE"));
    expect((await handleMfa(request())).status).toBe(503);
    expect(f.queue).not.toHaveBeenCalledWith("queue_email", expect.anything());
  });
  it("attempts cleanup even when reset and cleanup both fail", async () => {
    f.remove.mockRejectedValue(new Error("SYNTHETIC_RESET_FAILURE"));
    f.clearApproval.mockRejectedValue(new Error("SYNTHETIC_CLEANUP_FAILURE"));
    expect((await handleMfa(request())).status).toBe(503);
    expect(f.clearApproval).toHaveBeenCalledOnce();
    expect(f.queue).not.toHaveBeenCalled();
  });
  it("ends target sessions and queues one notice after success", async () => {
    const r = await handleMfa(request());
    expect(r.status).toBe(200);
    expect(f.queue).toHaveBeenCalledWith("mfa_end_all_sessions", { p_user: target });
    const mailCalls = f.queue.mock.calls.filter((c) => c[0] === "queue_email");
    expect(mailCalls).toHaveLength(1);
    expect(mailCalls[0]?.[1]).toMatchObject({ p_template: "mfa_reset" });
  });
});
