import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ rpc: vi.fn(), session: vi.fn(), fetch: vi.fn() }));
vi.mock("../src/lib/supabase", () => ({
  supabase: { rpc: m.rpc, auth: { getSession: m.session } },
}));
vi.mock("../src/lib/security-client", () => ({ ensureStepUp: vi.fn(), securityRequest: vi.fn() }));
import { rpc } from "../src/lib/api";
beforeEach(() => {
  vi.clearAllMocks();
  m.session.mockResolvedValue({ data: { session: { access_token: "synthetic-only" } } });
  m.fetch.mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", m.fetch);
});
it("expired RPC sessions show sign-in remedy without reporting server errors", async () => {
  m.rpc.mockResolvedValue({ error: { code: "PGRST301", message: "synthetic-private" } });
  await expect(rpc("onboarding_status")).rejects.toMatchObject({
    message: "Please sign in again",
    code: "PGRST301",
    stage: "rpc",
  });
  expect(m.fetch).not.toHaveBeenCalled();
});
it("database failures retain code/stage without serializing private messages", async () => {
  m.rpc.mockResolvedValue({ error: { code: "08006", message: "synthetic-private" } });
  await expect(rpc("onboarding_status")).rejects.toMatchObject({ code: "08006", stage: "rpc" });
  await Promise.resolve();
  expect(JSON.parse(m.fetch.mock.calls[0][1].body)).toEqual({
    source: "rpc",
    fn: "onboarding_status",
    code: "08006",
    stage: "rpc",
  });
});
