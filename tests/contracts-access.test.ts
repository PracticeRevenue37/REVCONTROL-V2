import { beforeEach, expect, it, vi } from "vitest";
const f = vi.hoisted(() => ({ auth: vi.fn(), rate: vi.fn() }));
vi.mock("../src/backend/fns/_shared/security.server", () => ({
  authenticatedSecurity: f.auth,
  takeRate: f.rate,
}));
import { handleContracts } from "../src/backend/fns/contracts.server";
const req = () =>
  new Request("https://example.test/contracts", {
    method: "POST",
    body: JSON.stringify({ action: "save", org_id: "11111111-1111-4111-8111-111111111111" }),
  });
beforeEach(() => vi.clearAllMocks());
it("denies anonymous contract actions", async () => {
  f.auth.mockResolvedValue(null);
  expect((await handleContracts(req())).status).toBe(401);
});
it.each(["sales", "coder"])("denies %s", async (role) => {
  f.auth.mockResolvedValue({ ctx: { role } });
  expect((await handleContracts(req())).status).toBe(403);
});
for (const role of ["practice_owner", "practice_member", "admin"])
  it(`${role} cannot bypass tenant authorization`, async () => {
    f.auth.mockResolvedValue({
      ctx: { role },
      db: { rpc: async () => ({ data: false, error: null }) },
    });
    expect((await handleContracts(req())).status).toBe(403);
    expect(f.rate).not.toHaveBeenCalled();
  });
