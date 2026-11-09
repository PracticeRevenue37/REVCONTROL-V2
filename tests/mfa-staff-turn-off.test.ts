import { describe, expect, it, vi } from "vitest";

const deleteFactor = vi.fn();
vi.mock("../src/backend/fns/_shared/security.server", () => ({
  authenticatedSecurity: vi.fn(),
  securityHash: vi.fn(async (s: string) => s),
  takeRate: vi.fn(async () => true),
  safeSecurityError: (s = 400) => Response.json({ error: "Request failed" }, { status: s }),
  securityClient: () => ({
    auth: {
      getUser: async () => ({ data: { user: { id: "staff-1" } }, error: null }),
      getClaims: async () => ({ data: { claims: { aal: "aal2" } } }),
    },
    rpc: async (n: string) => ({
      data: n === "my_context" ? { role: currentRole, org_id: "o" } : true,
    }),
  }),
}));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    auth: { admin: { mfa: { listFactors: vi.fn(), deleteFactor } } },
    from: vi.fn(),
  },
}));
let currentRole = "admin";
const { handleMfa } = await import("../src/backend/fns/mfa.server");
const call = () =>
  handleMfa(
    new Request("http://x/api/public/mfa", {
      method: "POST",
      headers: { authorization: "Bearer t" },
      body: JSON.stringify({ action: "turn_off", code: "123456" }),
    }),
  );

describe("staff cannot disable two-step sign-in via the server (PRD 13.2)", () => {
  for (const r of ["admin", "coder", "sales"])
    it(`${r} calling turn_off directly is rejected`, async () => {
      currentRole = r;
      const res = await call();
      expect(res.status).toBe(403);
      expect(deleteFactor).not.toHaveBeenCalled();
    });
});
