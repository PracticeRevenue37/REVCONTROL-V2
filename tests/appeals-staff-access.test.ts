import { beforeEach, expect, it, vi } from "vitest";
import { canUseAppeals } from "@/lib/auth-roles";

const f = vi.hoisted(() => ({ role: "practice_owner", rpc: vi.fn() }));
vi.mock("@/backend/fns/_shared/security.server", () => ({
  authenticatedSecurity: async () => ({ ctx: { role: f.role }, user: { id: "synthetic" }, db: { rpc: f.rpc } }),
}));
vi.mock("@/backend/fns/_shared/phi-keys.server", () => ({ decryptWithKey: vi.fn() }));
import { handleAppeals } from "@/backend/fns/appeals.server";
beforeEach(() => { f.rpc.mockReset(); });

it.each(["practice_owner", "practice_member", "sales"])("refuses %s before any Appeals operation", async (role) => {
  f.role = role;
  expect(canUseAppeals(role)).toBe(false);
  for (const action of ["readiness", "generate", "link_remit", "download"]) {
    const response = await handleAppeals(new Request("https://example.test/appeals", { method: "POST", body: JSON.stringify({ action }) }));
    expect(response.status).toBe(403);
  }
  expect(f.rpc).not.toHaveBeenCalled();
});

it.each(["coder", "admin"])("allows %s through the role gate while retaining validation", async (role) => {
  f.role = role;
  expect(canUseAppeals(role)).toBe(true);
  const response = await handleAppeals(new Request("https://example.test/appeals", { method: "POST", body: JSON.stringify({ action: "generate", appeal_id: "invalid" }) }));
  expect(response.status).toBe(400);
});