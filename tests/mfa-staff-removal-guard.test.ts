import { describe, expect, it, vi, beforeEach } from "vitest";

const calls: string[] = [];
let role = "practice_owner";
const table = (name: string) => {
  const q = {
    _n: name,
    select: () => q,
    eq: () => q,
    is: () => q,
    maybeSingle: async () => ({ data: name === "profiles" ? { org_id: "o" } : null }),
    upsert: async (_r: { had_verified?: boolean; approved_by?: string }) => ({}),
    delete: () => q,
    insert: async () => ({}),
  };
  q.upsert = async (r: { had_verified?: boolean; approved_by?: string }) => {
    calls.push(`upsert:${name}:${r.had_verified ?? r.approved_by ?? ""}`);
    return {};
  };
  q.delete = () => {
    calls.push(`delete:${name}`);
    return q;
  };
  q.insert = async () => ({});
  return q;
};
const admin = {
  from: table,
  rpc: async () => ({ data: 1 }),
  auth: {
    admin: {
      getUserById: async () => ({ data: { user: { email: "x@example.test" } } }),
      listUsers: async () => ({ data: { users: [] } }),
      mfa: {
        listFactors: async () => ({
          data: { factors: [{ id: "f1", status: "verified", factor_type: "totp" }] },
        }),
        deleteFactor: async () => {
          calls.push("deleteFactor");
          return {};
        },
      },
    },
  },
};
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: admin }));
vi.mock("../src/backend/fns/_shared/security.server", () => ({
  authenticatedSecurity: async () => ({
    user: { id: "admin-1" },
    db: { rpc: async (n: string) => ({ data: n === "is_admin" ? true : null, error: null }) },
  }),
  securityHash: async (s: string) => s,
  takeRate: async () => true,
  safeSecurityError: (s = 400) => Response.json({}, { status: s }),
  securityClient: () => ({
    auth: {
      getUser: async () => ({ data: { user: { id: "u1" } }, error: null }),
      getClaims: async () => ({ data: { claims: { aal: "aal2" } } }),
    },
    rpc: async (n: string) => ({ data: n === "my_context" ? { role, org_id: "o" } : true }),
  }),
}));
globalThis.fetch = vi.fn(async () => Response.json({ id: "c1" })) as never;
const { handleMfa } = await import("../src/backend/fns/mfa.server");
const post = (body: object) =>
  handleMfa(
    new Request("http://x", {
      method: "POST",
      headers: { authorization: "Bearer t" },
      body: JSON.stringify(body),
    }),
  );
const coder = "11111111-1111-1111-1111-111111111111";

describe("staff MFA removal guard", () => {
  beforeEach(() => {
    calls.length = 0;
  });
  it("admin reset of a coder: approval is created before removal and deleted after", async () => {
    const r = await post({ action: "admin_reset", user_id: coder });
    expect(r.status).toBe(200);
    expect(calls.indexOf("upsert:mfa_reset_approvals:admin-1")).toBeLessThan(
      calls.indexOf("deleteFactor"),
    );
    expect(calls).toContain("upsert:staff_mfa_state:false");
    expect(calls.lastIndexOf("delete:mfa_reset_approvals")).toBeGreaterThan(
      calls.indexOf("deleteFactor"),
    );
  });
  it("practice user turning off works and needs no staff approval", async () => {
    role = "practice_owner";
    const r = await post({ action: "turn_off", code: "123456" });
    expect(r.status).toBe(200);
    expect(calls).toContain("deleteFactor");
    expect(calls.some((c) => c.includes("mfa_reset_approvals"))).toBe(false);
  });
});
