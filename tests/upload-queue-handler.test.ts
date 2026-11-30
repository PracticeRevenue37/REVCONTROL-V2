import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(), auth: vi.fn(), visible: vi.fn(), userRpc: vi.fn(),
  target: vi.fn(), update: vi.fn(), adminRpc: vi.fn(), download: vi.fn(),
}));
vi.mock("@supabase/supabase-js", () => ({ createClient: mocks.createClient }));
import { handler } from "@/backend/fns/parse-file.server";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.createClient.mockReset();
  vi.stubEnv("SUPABASE_URL", "https://sample-test.invalid");
  vi.stubEnv("SUPABASE_ANON_KEY", "SAMPLE-TEST-public");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "SAMPLE-TEST-worker");
  mocks.auth.mockResolvedValue({ data: { user: { id: "sample-test-owner" } } });
  mocks.visible.mockResolvedValue({ data: { id: "sample-test-file", org_id: "sample-test-org" } });
  mocks.userRpc.mockResolvedValue({ data: "sample-test-org" });
  mocks.target.mockResolvedValue({ data: { status: "uploaded", error: null, batch_id: "sample-test-batch" } });
  mocks.update.mockResolvedValue({ error: null });
  mocks.adminRpc.mockImplementation(async (name: string) => {
    if (name === "upload_background_ready" || name === "upload_wake_worker")
      return { data: true, error: null };
    throw new Error("Unexpected inline queue operation");
  });
  const query = (single: typeof mocks.target) => {
    let updating = false;
    const q = {
      select: () => q,
      update: (payload: unknown) => { updating = true; mocks.update(payload); return q; },
      eq: () => q,
      in: () => q,
      single,
      maybeSingle: single,
      then: (resolve: (v: unknown) => unknown) =>
        Promise.resolve(updating ? { error: null } : single()).then(resolve),
    };
    return q;
  };
  mocks.createClient.mockReturnValueOnce({
    auth: { getUser: mocks.auth }, from: () => query(mocks.visible), rpc: mocks.userRpc,
  }).mockReturnValueOnce({
    from: () => query(mocks.target), rpc: mocks.adminRpc,
    storage: { from: () => ({ download: mocks.download }) },
  });
});
afterEach(() => vi.unstubAllEnvs());

const request = () => new Request("https://sample-test.invalid/api/public/fn/parse-file", {
  method: "POST", headers: { Authorization: "Bearer SAMPLE-TEST-session", "Content-Type": "application/json" },
  body: JSON.stringify({ file_id: "sample-test-file" }),
});

describe("background upload HTTP requests", () => {
  it.each(["uploaded", "quarantined", "parsing"])("only wakes the worker for a %s file", async (status) => {
    mocks.target.mockResolvedValue({ data: { status, error: null, batch_id: "sample-test-batch" } });
    const response = await handler(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "queued" });
    expect(mocks.adminRpc.mock.calls.map(([name]) => name)).toEqual(["upload_background_ready", "upload_wake_worker"]);
    expect(mocks.download).not.toHaveBeenCalled();
  });
  it.each([
    { status: "failed", error: { message: "We couldn't read this file." } },
    { status: "needs_mapping", error: { message: "Not used in the audit." } },
    { status: "uploaded", error: { message: "Waiting for the charge detail / 837P file." } },
  ])("resets and queues retry for $status files without 409 slot wait", async (state) => {
    mocks.target.mockResolvedValue({ data: { ...state, batch_id: "sample-test-batch" } });
    const response = await handler(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "queued" });
    expect(mocks.update).toHaveBeenCalledWith({
      status: "uploaded",
      error: null,
      processing_started_at: null,
    });
    expect(mocks.adminRpc.mock.calls.map(([name]) => name)).toEqual(["upload_background_ready", "upload_wake_worker"]);
    expect(mocks.download).not.toHaveBeenCalled();
  });
  it("refuses a signed-out caller before privileged access", async () => {
    mocks.auth.mockResolvedValue({ data: { user: null } });
    expect((await handler(request())).status).toBe(401);
    expect(mocks.createClient).toHaveBeenCalledTimes(1);
    expect(mocks.adminRpc).not.toHaveBeenCalled();
  });
  it("refuses a different practice before privileged access", async () => {
    mocks.userRpc.mockResolvedValue({ data: "sample-test-other-org" });
    expect((await handler(request())).status).toBe(403);
    expect(mocks.createClient).toHaveBeenCalledTimes(1);
    expect(mocks.adminRpc).not.toHaveBeenCalled();
  });
  it("does not fall back to inline work after a real capability failure", async () => {
    mocks.adminRpc.mockResolvedValue({ data: null, error: { code: "42501" } });
    expect((await handler(request())).status).toBe(503);
    expect(mocks.adminRpc).toHaveBeenCalledTimes(1);
    expect(mocks.download).not.toHaveBeenCalled();
  });
  it("reports wake failure without processing the file in the page request", async () => {
    mocks.adminRpc.mockImplementation(async (name: string) => name === "upload_background_ready"
      ? { data: true, error: null } : { data: null, error: { code: "XX000" } });
    expect((await handler(request())).status).toBe(503);
    expect(mocks.download).not.toHaveBeenCalled();
  });
});