import { beforeEach, expect, it, vi } from "vitest";
const f = vi.hoisted(() => ({ gate: vi.fn(), accept: vi.fn(), auth: vi.fn() }));
vi.mock("@/backend/fns/_shared/security.server", () => ({ authenticatedSecurity: f.auth }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { rpc: f.accept } }));
import { handleBaaDownload } from "@/backend/fns/baa-download.server";
const org = "11111111-1111-4111-8111-111111111111";
const provider = { first_name: "Synthetic", last_name: "Provider" };
const staff = [{ first_name: "Synthetic", last_name: "Staff" }];
const body = { action: "accept", entity: "Synthetic Practice", address: "1 Synthetic Way", signer_name: "Synthetic Owner", npi_tin: "1290554124", signature: "Synthetic Owner", agree: true };
const request = (extra = {}) => new Request("https://example.test/api/public/fn/baa-download", { method: "POST", headers: { "cf-connecting-ip": "192.0.2.1" }, body: JSON.stringify({ ...body, ...extra }) });
const err = async (r: Response) => ((await r.json()) as { error?: string }).error ?? "";
beforeEach(() => {
  vi.clearAllMocks(); f.gate.mockResolvedValue({ data: true, error: null }); f.accept.mockResolvedValue({ data: "synthetic-agreement", error: null });
  f.auth.mockResolvedValue({ ctx: { org_id: org, role: "practice_owner", is_test: true }, user: { id: "synthetic-owner", email: "synthetic@example.invalid" }, db: { rpc: f.gate } });
});
it("box ticked + zero staff signs through the unchanged roster RPC", async () => {
  const signing_roster = { provider, staff: [] };
  expect((await handleBaaDownload(request({ signing_roster, no_staff: true }))).status).toBe(200);
  expect(f.accept).toHaveBeenCalledWith("baa_accept_roster_0186", expect.objectContaining({ p_roster: signing_roster }));
  expect(Object.keys(f.accept.mock.calls[0][1] as object)).not.toContain("p_no_staff");
});
it("box not ticked + zero staff is blocked with the staff message", async () => {
  const r = await handleBaaDownload(request({ signing_roster: { provider, staff: [] } }));
  expect(r.status).toBe(400); expect(await err(r)).toMatch(/staff signer/i); expect(f.accept).not.toHaveBeenCalled();
});
it("staff added later signs normally", async () => {
  expect((await handleBaaDownload(request({ signing_roster: { provider, staff }, no_staff: false }))).status).toBe(200);
  expect(f.accept).toHaveBeenCalledWith("baa_accept_roster_0186", expect.objectContaining({ p_roster: { provider, staff } }));
});
it("blank provider gets a provider message, not the staff message", async () => {
  const r = await handleBaaDownload(request({ signing_roster: { provider: { first_name: "", last_name: "" }, staff: [] }, no_staff: true }));
  expect(r.status).toBe(400); const m = await err(r); expect(m).toMatch(/provider/i); expect(m).not.toMatch(/staff/i); expect(f.accept).not.toHaveBeenCalled();
});
it("no_staff true together with staff entries is refused", async () => {
  const r = await handleBaaDownload(request({ signing_roster: { provider, staff }, no_staff: true }));
  expect(r.status).toBe(400); expect(f.accept).not.toHaveBeenCalled();
});
