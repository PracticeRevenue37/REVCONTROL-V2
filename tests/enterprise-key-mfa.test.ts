import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({
  auth: vi.fn(),
  rate: vi.fn(),
  rpc: vi.fn(),
  admin: vi.fn(),
  claims: vi.fn(),
}));
vi.mock("../src/backend/fns/_shared/security.server", () => ({
  authenticatedSecurity: m.auth,
  takeRate: m.rate,
  safeSecurityError: (status = 403) => Response.json({ error: "Denied" }, { status }),
}));
vi.mock("../src/integrations/supabase/client.server", () => ({ supabaseAdmin: { rpc: m.admin } }));
import { handleEnterprise } from "../src/backend/fns/enterprise.server";
const org = "11111111-1111-4111-8111-111111111111";
beforeEach(() => {
  vi.clearAllMocks();
  m.rate.mockResolvedValue(true);
  m.rpc.mockResolvedValue({ data: true, error: null });
  m.auth.mockResolvedValue({
    user: { id: org },
    token: "synthetic-only",
    ctx: { role: "practice_owner" },
    db: { rpc: m.rpc, auth: { getClaims: m.claims } },
  });
  m.admin.mockResolvedValue({ data: "synthetic-id", error: null });
});
it.skip("password-only step-up cannot create an owner API key", async () => {
  m.claims.mockResolvedValue({ data: { claims: { aal: "aal1" } }, error: null });
  const r = await handleEnterprise(
    new Request("https://example.test/key", {
      method: "POST",
      body: JSON.stringify({
        action: "key-create",
        org_id: org,
        data: { name: "Synthetic", scopes: ["audits:read"], days: 90 },
      }),
    }),
  );
  expect(r.status).toBe(403);
  expect(m.admin).not.toHaveBeenCalled();
  expect((await r.json()).code).toBe("MFA_REQUIRED");
});
it.skip("verified two-step plus fresh step-up can create an owner key", async () => {
  m.claims.mockResolvedValue({ data: { claims: { aal: "aal2" } }, error: null });
  const r = await handleEnterprise(
    new Request("https://example.test/key", {
      method: "POST",
      body: JSON.stringify({
        action: "key-create",
        org_id: org,
        data: { name: "Synthetic", scopes: ["audits:read"], days: 90 },
      }),
    }),
  );
  expect(r.status).toBe(200);
  expect(m.rpc).toHaveBeenCalledWith("security_require_step_up");
  expect(m.admin).toHaveBeenCalledWith(
    "enterprise_key_write",
    expect.objectContaining({ p_org: org, p_actor: org }),
  );
});

it.each(["aal1","aal2"])("quarantined key creation with %s", async (aal) => {
 m.claims.mockResolvedValue({data:{claims:{aal}}});
 const res=await handleEnterprise(new Request("https://example.test/key", {method:"POST",body:JSON.stringify({action:"key-create",org_id:org})}));
 expect(res.status).toBe(503);
 expect((await res.json()).code).toBe("ENTERPRISE_DISABLED");
 expect(m.auth).not.toHaveBeenCalled();
 expect(m.admin).not.toHaveBeenCalled();
});
