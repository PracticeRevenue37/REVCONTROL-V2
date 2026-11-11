import { expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ auth: vi.fn(), rpc: vi.fn(), session: vi.fn() }));
vi.mock("../src/lib/supabase", () => ({ supabase: { rpc: m.rpc, auth: { getSession: m.session } } }));
vi.mock("../src/lib/security-client", () => ({ ensureStepUp: vi.fn(), securityRequest: vi.fn() }));
vi.mock("../src/backend/fns/_shared/security.server", () => ({ authenticatedSecurity: m.auth, safeSecurityError: vi.fn(), takeRate: vi.fn() }));
import { rpc, invoke } from "../src/lib/api";
import { handleEnterprise } from "../src/backend/fns/enterprise.server";
it("held overview and optional branding make no authenticated or network calls", async () => {
  expect(await invoke("enterprise", { action: "overview" })).toEqual({ accounts: [] });
  expect(await rpc("enterprise_brand", { p_org: "synthetic" })).toBeNull();
  expect(m.rpc).not.toHaveBeenCalled();
  expect(m.session).not.toHaveBeenCalled();
});
it("held server rejects before authentication or data access", async () => {
  expect((await handleEnterprise(new Request("https://example.test"))).status).toBe(503);
  expect(m.auth).not.toHaveBeenCalled();
});
it("held enterprise RPCs never reach the database", async () => {
  await expect(rpc("enterprise_dashboard", {})).rejects.toMatchObject({ code: "ENTERPRISE_HELD" });
  expect(m.rpc).not.toHaveBeenCalled();
});