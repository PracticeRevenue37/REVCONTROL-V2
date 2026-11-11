import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ auth: vi.fn(), query: vi.fn(), rpc: vi.fn() }));
vi.mock("../src/lib/enterprise", async (load) => ({ ...await load<typeof import("../src/lib/enterprise")>(), ENTERPRISE_AVAILABLE: true }));
vi.mock("../src/backend/fns/_shared/security.server", () => ({
  authenticatedSecurity: m.auth,
  takeRate: async () => true,
  safeSecurityError: (status = 403) => Response.json({}, { status }),
}));
import { handleEnterprise } from "../src/backend/fns/enterprise.server";
beforeEach(() => {
  vi.clearAllMocks();
  m.auth.mockResolvedValue({
    user: { id: "synthetic" },
    db: { rpc: m.rpc, from: () => ({ select: () => ({ order: m.query }) }) },
  });
});
const request = (body: string) => new Request("https://example.test", { method: "POST", body });
it.each(["{", '{"action":"unknown"}'])(
  "bad input returns 400 before data queries: %s",
  async (body) => {
    const res = await handleEnterprise(request(body));
    expect(res.status).toBe(400);
    expect(m.query).not.toHaveBeenCalled();
    expect((await res.json()).code).toBe("BAD_INPUT");
  },
);
it("returned database errors preserve their code and query stage with 503", async () => {
  m.query.mockResolvedValue({ error: { code: "08006", message: "synthetic-private" } });
  const res = await handleEnterprise(request('{"action":"overview"}'));
  expect(res.status).toBe(503);
  expect(await res.json()).toMatchObject({ code: "08006", stage: "query" });
});
it("unexpected failures return 500 without exception text", async () => {
  m.query.mockRejectedValue(new Error("synthetic-private"));
  const res = await handleEnterprise(request('{"action":"overview"}'));
  expect(res.status).toBe(500);
  expect(await res.json()).toMatchObject({ code: "INTERNAL_ERROR", stage: "server" });
});
