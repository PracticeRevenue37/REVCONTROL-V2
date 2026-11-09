import { beforeEach, describe, expect, it, vi } from "vitest";
const f = vi.hoisted(() => ({ auth: vi.fn(), rate: vi.fn() }));
vi.mock("../src/backend/fns/_shared/security.server", () => ({
  authenticatedSecurity: f.auth,
  takeRate: f.rate,
}));
import { handleScrubber } from "../src/backend/fns/claim-scrubber.server";
const req = () =>
  new Request("https://example.test/scrubber", {
    method: "POST",
    body: JSON.stringify({ action: "recheck", org_id: "11111111-1111-4111-8111-111111111111" }),
  });
beforeEach(() => {
  vi.clearAllMocks();
  f.rate.mockResolvedValue(true);
});
describe("claim scrubber trusted boundary", () => {
  it("denies missing verified session", async () => {
    f.auth.mockResolvedValue(null);
    expect((await handleScrubber(req())).status).toBe(401);
  });
  it("denies sales claim access", async () => {
    f.auth.mockResolvedValue({ ctx: { role: "sales" } });
    expect((await handleScrubber(req())).status).toBe(403);
  });
  for (const role of ["practice_owner", "practice_member", "coder", "admin"])
    it(`${role} cannot cross tenant authorization`, async () => {
      const rpc = vi.fn().mockResolvedValue({ data: false, error: null });
      f.auth.mockResolvedValue({ ctx: { role }, db: { rpc } });
      expect((await handleScrubber(req())).status).toBe(403);
      expect(rpc).toHaveBeenCalledWith("scrub_can_access", {
        p_org: "11111111-1111-4111-8111-111111111111",
      });
      expect(f.rate).not.toHaveBeenCalled();
    });
  it("fails closed on tenant check failure", async () => {
    f.auth.mockResolvedValue({
      ctx: { role: "admin" },
      db: { rpc: async () => ({ data: null, error: { code: "unavailable" } }) },
    });
    expect((await handleScrubber(req())).status).toBe(403);
  });
});
