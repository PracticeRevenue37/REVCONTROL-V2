import { beforeEach, describe, expect, it, vi } from "vitest";

const { rpc, checkHealth, from } = vi.hoisted(() => ({
  rpc: vi.fn(),
  checkHealth: vi.fn(),
  from: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => options }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { rpc, from } }));
vi.mock("@/backend/fns/_shared/health.server", () => ({ checkHealth }));
import { Route } from "../src/routes/api/health";

const handler = (Route as unknown as { server: { handlers: { GET: () => Promise<Response> } } })
  .server.handlers.GET;
describe("disabled public status endpoint", () => {
  beforeEach(() => vi.clearAllMocks());
  it("returns 200 coming-soon without reading health or incidents when the flag is off", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    const response = await handler();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ comingSoon: true });
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(rpc).toHaveBeenCalledWith("feature_enabled", { p_flag: "status_page" });
    expect(checkHealth).not.toHaveBeenCalled();
  });
  it("preserves 503 for an actual flag lookup failure", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "UNAVAILABLE" } });
    const response = await handler();
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "Status unavailable" });
    expect(checkHealth).not.toHaveBeenCalled();
  });
  it("failed incident reads never masquerade as an empty incident history", async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    checkHealth.mockResolvedValue({ status: "ok", checkedAt: "2026-11-09", checks: { ai: "ok" } });
    const query = {
      select: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      limit: vi
        .fn()
        .mockResolvedValue({
          data: null,
          error: { code: "UNAVAILABLE", message: "private error must not leave" },
        }),
    };
    from.mockReturnValue(query);
    const response = await handler();
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "Incident status unavailable" });
  });
  it("public health excludes detailed telemetry and incident fields not selected for publication", async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    checkHealth.mockResolvedValue({
      status: "ok",
      checkedAt: "2026-11-09",
      checks: { ai: "ok" },
      queue: { pending: 99 },
      private_error: "must not leave",
    });
    const query = {
      select: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue({ data: [], error: null }),
    };
    from.mockReturnValue(query);
    const response = await handler();
    expect(await response.json()).toEqual({
      status: "ok",
      checkedAt: "2026-11-09",
      checks: { ai: "ok" },
      incidents: [],
    });
    expect(query.select).toHaveBeenCalledWith("id,component,note,status,created_at");
  });
});
