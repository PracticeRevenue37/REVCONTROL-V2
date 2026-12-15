import { beforeEach, expect, it, vi } from "vitest";
const f = vi.hoisted(() => ({ gate: vi.fn(), accept: vi.fn(), auth: vi.fn() }));
vi.mock("@/backend/fns/_shared/security.server", () => ({ authenticatedSecurity: f.auth }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { rpc: f.accept } }));
import { handleBaaDownload } from "@/backend/fns/baa-download.server";
const org = "11111111-1111-4111-8111-111111111111";
const roster = { provider: { first_name: "Synthetic", last_name: "Provider" }, staff: [{ first_name: "Synthetic", last_name: "Staff" }] };
const body = { action: "accept", entity: "Synthetic Practice", address: "1 Synthetic Way", signer_name: "Synthetic Owner", npi_tin: "1290554124", signature: "Synthetic Owner", agree: true };
const request = (extra = {}) => new Request("https://example.test/api/public/fn/baa-download", { method: "POST", headers: { "cf-connecting-ip": "192.0.2.1" }, body: JSON.stringify({ ...body, ...extra }) });
beforeEach(() => {
  vi.clearAllMocks(); f.gate.mockResolvedValue({ data: true, error: null }); f.accept.mockResolvedValue({ data: "synthetic-agreement", error: null });
  f.auth.mockResolvedValue({ ctx: { org_id: org, role: "practice_owner", is_test: true }, user: { id: "synthetic-owner", email: "synthetic@example.invalid" }, db: { rpc: f.gate } });
});
it("enabled Test signing uses one atomic roster RPC with server-pinned actor and legal hash", async () => {
  expect((await handleBaaDownload(request({ signing_roster: roster }))).status).toBe(200);
  expect(f.accept).toHaveBeenCalledTimes(1);
  expect(f.accept).toHaveBeenCalledWith("baa_accept_roster_0186", expect.objectContaining({ p_roster: roster, p_actor: "synthetic-owner", p_hash: "3a76423288d1101c105e75a3c087d53ecc0cdfd92731682f9f56381c0039de6f", p_agree: true }));
});
it("missing roster is refused before an acceptance write", async () => {
  expect((await handleBaaDownload(request())).status).toBe(400); expect(f.accept).not.toHaveBeenCalled();
});
it("empty staff requires the explicit no-staff declaration", async () => {
  const signing_roster = { provider: roster.provider, staff: [] };
  expect((await handleBaaDownload(request({ signing_roster }))).status).toBe(400);
  expect((await handleBaaDownload(request({ signing_roster, no_staff: true }))).status).toBe(200);
});
it("a failed gate is fail-closed, never legacy signing", async () => {
  f.gate.mockResolvedValue({ data: null, error: { code: "42501" } });
  expect((await handleBaaDownload(request({ signing_roster: roster }))).status).toBe(503); expect(f.accept).not.toHaveBeenCalled();
});
it("real practices retain the original signing RPC when the gate is off", async () => {
  f.gate.mockResolvedValue({ data: false, error: null });
  f.auth.mockResolvedValue({ ctx: { org_id: org, role: "practice_owner", is_test: false }, user: { id: "synthetic-owner", email: "synthetic@example.invalid" }, db: { rpc: f.gate } });
  expect((await handleBaaDownload(request())).status).toBe(200); expect(f.gate).toHaveBeenCalledWith("changes_0186_enabled", { p_org: org });
  expect(f.accept).toHaveBeenCalledWith("baa_accept_v20261130", expect.not.objectContaining({ p_roster: expect.anything() }));
});
it("real practices use the same atomic roster RPC when enabled", async () => {
  f.auth.mockResolvedValue({ ctx: { org_id: org, role: "practice_owner", is_test: false }, user: { id: "synthetic-owner", email: "synthetic@example.invalid" }, db: { rpc: f.gate } });
  expect((await handleBaaDownload(request({ signing_roster: roster }))).status).toBe(200);
  expect(f.accept).toHaveBeenCalledWith("baa_accept_roster_0186", expect.objectContaining({ p_roster: roster, p_actor: "synthetic-owner" }));
});
it.each(["practice_member", "admin", "coder", "sales"])("%s cannot sign as the owner", async role => {
  f.auth.mockResolvedValue({ ctx: { org_id: org, role, is_test: true }, user: { id: "synthetic-owner" }, db: { rpc: f.gate } });
  expect((await handleBaaDownload(request({ signing_roster: roster }))).status).toBe(403); expect(f.accept).not.toHaveBeenCalled();
});
