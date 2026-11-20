import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ auth: vi.fn(), submit: vi.fn(), dispatch: vi.fn() }));
vi.mock("@/backend/fns/send-email.server", () => ({ processOutbox: mocks.dispatch }));
vi.mock("@/backend/fns/_shared/security.server", () => ({
  authenticatedSecurity: mocks.auth,
}));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { rpc: mocks.submit } }));
import { getHandler } from "@/backend/fns/call-requests.server";
const contact = {
  name: "Synthetic Caller",
  practice: "Synthetic Practice",
  email: "caller@example.test",
  phone: "+1 202 555 0123",
  day: "2099-12-01",
  start: "09:00",
  end: "10:00",
  timezone: "America/New_York",
  topic: "pricing",
};
const body = {
  contact,
  submission_key: "00000000-0000-4000-8000-000000000001",
};
beforeEach(() => {
  vi.clearAllMocks();
  mocks.auth.mockResolvedValue({ ctx: { org_id: "verified-org" }, user: { id: "verified-user" } });
  mocks.submit.mockResolvedValue({ data: "saved-request", error: null });
  mocks.dispatch.mockResolvedValue({ sent: 1 });
});
const request = (value = body, origin = "https://example.test") =>
  new Request("https://example.test/api/public/fn/call-requests", {
    method: "POST",
    headers: { origin, "Content-Type": "application/json" },
    body: JSON.stringify(value),
  });
it("saves with server identity and confirms only durable success", async () => {
  const response = await getHandler()(request());
  expect(response.status).toBe(200);
  expect(mocks.submit).toHaveBeenCalledWith(
    "call_request_submit",
    expect.objectContaining({ p_user: "verified-user", p_org: "verified-org" }),
  );
  expect((await response.json()).ok).toBe(true);
  expect(mocks.submit).toHaveBeenCalledTimes(1);
  expect(mocks.dispatch).toHaveBeenCalledWith(expect.anything(), "saved-request");
});
it("does not confirm a failed save", async () => {
  mocks.submit.mockResolvedValue({ error: { code: "P0429" } });
  const r = await getHandler()(request());
  expect(r.status).toBe(429);
  expect((await r.json()).ok).toBeUndefined();
  expect(mocks.dispatch).not.toHaveBeenCalled();
});
it("rejects cross-origin submission before storage", async () => {
  expect((await getHandler()(request(body, "https://other.test"))).status).toBe(403);
  expect(mocks.submit).not.toHaveBeenCalled();
});
it.each([false, true])("refuses an unverified session (authorization header: %s)", async (header) => {
  mocks.auth.mockResolvedValue(null);
  const req = request();
  if (header) req.headers.set("authorization", "Bearer invalid-synthetic");
  expect((await getHandler()(req)).status).toBe(401);
  expect(mocks.submit).not.toHaveBeenCalled();
});
it("refuses unexpected patient data", async () => {
  expect(
    (
      await getHandler()(
        request({ ...body, contact: { ...contact, patient_name: "Forbidden" } } as typeof body),
      )
    ).status,
  ).toBe(400);
  expect(mocks.submit).not.toHaveBeenCalled();
});

it("retains a durable booking when immediate delivery fails", async () => {
  mocks.dispatch.mockRejectedValue(new Error("synthetic failure"));
  const response = await getHandler()(request());
  expect(response.status).toBe(200);
  expect((await response.json()).ok).toBe(true);
});
