import { beforeEach, it, expect, vi } from "vitest";
const f = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn(), rate: vi.fn() }));
vi.mock("../src/integrations/supabase/client.server", () => ({
  supabaseAdmin: { from: f.from, rpc: f.rpc },
}));
vi.mock("../src/backend/fns/_shared/security.server", () => ({ takeRate: f.rate }));
import { handleEnterpriseApi } from "../src/backend/fns/enterprise-api.server";
const org = "11111111-1111-4111-8111-111111111111",
  other = "22222222-2222-4222-8222-222222222222";
// Synthetic local credential only, never a configured key.
const request = (path: string, authenticated = true) =>
  new Request(`https://example.test/api/public/v1/${path}`, {
    headers: authenticated ? { authorization: `Bearer rvl_${"a".repeat(64)}` } : {},
  });
beforeEach(() => {
  vi.clearAllMocks();
  f.rate.mockResolvedValue(true);
});
function credential(overrides = {}) {
  const row = {
    id: "key",
    org_id: org,
    scopes: ["audits:read", "findings:read", "reports:read"],
    expires_at: "2030-01-01",
    revoked_at: null,
    ...overrides,
  };
  const query = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue({ data: row, error: null }),
  };
  f.from.mockReturnValue(query);
  return query;
}
it.skip("anonymous API call is denied", async () =>
  expect((await handleEnterpriseApi(request("audits", false))).status).toBe(401));
it("writes are rejected before credential or report access", async () => {
  for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
    const r = await handleEnterpriseApi(
      new Request("https://example.test/api/public/v1/audits", { method }),
    );
    expect(r.status).toBe(405);
    expect(r.headers.get("allow")).toBe("GET");
  }
  expect(f.from).not.toHaveBeenCalled();
  expect(f.rpc).not.toHaveBeenCalled();
});
it("undocumented suffixes and empty resource segments never read tenant data", async () => {
  for (const path of [
    `audits/${other}/unexpected`,
    `findings/${other}/unexpected`,
    `pdf/rvl_${"a".repeat(64)}/unexpected`,
    `reports/${other}`,
    `reports/${other}/wrong`,
    `audits/`,
  ]) {
    expect((await handleEnterpriseApi(request(path))).status).toBe(404);
  }
  expect(f.from).not.toHaveBeenCalled();
  expect(f.rpc).not.toHaveBeenCalled();
});
it.skip("credential cannot select another organization", async () => {
  credential();
  expect((await handleEnterpriseApi(request(`audits?organization_id=${other}`))).status).toBe(403);
  expect(f.rpc).not.toHaveBeenCalled();
});
it.skip("expired credential is denied", async () => {
  credential({ expires_at: "2000-01-01" });
  expect((await handleEnterpriseApi(request("audits"))).status).toBe(401);
});
it.skip("revoked credential is denied", async () => {
  credential({ revoked_at: "2026-10-29" });
  expect((await handleEnterpriseApi(request("audits"))).status).toBe(401);
});
it.skip("wrong scope is denied", async () => {
  credential({ scopes: ["audits:read"] });
  expect((await handleEnterpriseApi(request(`findings/${other}`))).status).toBe(403);
});
it.skip("own report lookup uses key organization rather than caller report tenant", async () => {
  credential();
  f.rpc.mockResolvedValue({ data: null, error: null });
  expect((await handleEnterpriseApi(request(`audits/${other}`))).status).toBe(404);
  expect(f.rpc).toHaveBeenCalledWith("enterprise_report_summary", { p_org: org, p_report: other });
});
it.skip("own published report reads back", async () => {
  credential();
  f.rpc.mockResolvedValue({
    data: { report_id: other, org_id: org, opportunity: 861.02 },
    error: null,
  });
  const r = await handleEnterpriseApi(request(`audits/${other}`));
  expect(r.status).toBe(200);
  expect(await r.json()).toEqual({ data: { report_id: other, org_id: org, opportunity: 861.02 } });
});
it.skip("rate limit refuses further reads", async () => {
  credential();
  f.rate.mockResolvedValue(false);
  expect((await handleEnterpriseApi(request("audits"))).status).toBe(429);
  expect(f.rpc).not.toHaveBeenCalled();
});

// Retained enabled-path assertions above resume only with an approved Enterprise restoration.
it.each(["anonymous API call is denied", "credential cannot select another organization", "expired credential is denied", "revoked credential is denied", "wrong scope is denied", "own report lookup uses key organization rather than caller report tenant", "own published report reads back", "rate limit refuses further reads"])("quarantined: %s", async () => {
  const res = await handleEnterpriseApi(request("audits"));
  expect(res.status).toBe(503);
  expect((await res.json()).code).toBe("ENTERPRISE_DISABLED");
  expect(f.from).not.toHaveBeenCalled();
  expect(f.rpc).not.toHaveBeenCalled();
});
