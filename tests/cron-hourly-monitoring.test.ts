import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ rpc: vi.fn(), run: vi.fn(), log: vi.fn(), op: vi.fn(), alerts: vi.fn() }));
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ rpc: mocks.rpc }) }));
vi.mock("@/backend/fns/registry.server", () => ({ runFunction: mocks.run }));
vi.mock("@/backend/fns/_shared/observability.server", () => ({ logLine: mocks.log }));
vi.mock("@/backend/fns/_shared/ops-events.server", () => ({ recordOp: mocks.op }));
vi.mock("@/backend/fns/_shared/alerts.server", () => ({ runAlertChecks: mocks.alerts }));
import { handle } from "../src/routes/api/public/cron/$job";
beforeEach(() => {
  vi.stubEnv("SUPABASE_URL", "http://synthetic-backend");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "synthetic-service");
  mocks.rpc.mockReset().mockImplementation(async (name) => name === "cron_token_ok" ? { data: true, error: null } : { data: null, error: { code: "PGRST202", message: "Could not find the function public.monitoring_dispatch_due without parameters in the schema cache" } });
  mocks.run.mockReset().mockImplementation(async () => new Response("{}"));
  mocks.log.mockReset(); mocks.op.mockReset();
  mocks.alerts.mockReset().mockResolvedValue({ ok: true, results: {} });
});
const request = (token?: string) => new Request("http://localhost/api/public/cron/hourly", { method: "POST", headers: token ? { Authorization: `Bearer ${token}` } : {} });
it("denies anonymous callers before dispatch or siblings", async () => {
  expect((await handle(request(), "hourly")).status).toBe(401);
  expect(mocks.rpc).not.toHaveBeenCalled(); expect(mocks.run).not.toHaveBeenCalled();
});
it("denies invalid scheduler tokens without dispatch", async () => {
  mocks.rpc.mockResolvedValue({ data: false });
  expect((await handle(request("invalid"), "hourly")).status).toBe(401);
  expect(mocks.rpc).toHaveBeenCalledTimes(1); expect(mocks.run).not.toHaveBeenCalled();
});
it("continues hourly work and records not installed without claiming monitoring ran", async () => {
  const response = await handle(request("synthetic-cron"), "hourly");
  expect(await response.json()).toMatchObject({ monitoring: { status: "not installed" } });
  expect(mocks.run.mock.calls.map((c) => c[0])).toEqual(["daily-jobs", "daily-jobs", "billing"]);
  expect(mocks.alerts).toHaveBeenCalledTimes(1);
  expect(mocks.log).toHaveBeenCalledWith(expect.objectContaining({ fn: "hourly/monitoring", result: "not installed" }));
  expect(mocks.op).toHaveBeenCalledWith("cron_hourly", true, undefined);
});
it("records a real dispatch failure without stopping sibling jobs or exposing its message", async () => {
  mocks.rpc.mockImplementation(async (name) => name === "cron_token_ok" ? { data: true, error: null } : { data: null, error: { code: "42501", message: "PRIVATE DETAIL" } });
  const response = await handle(request("synthetic-cron"), "hourly");
  const body = await response.json();
  expect(body.monitoring).toEqual({ status: "failed", code: "MONITORING_DISPATCH_FAILED" });
  expect(JSON.stringify(body)).not.toContain("PRIVATE DETAIL");
  expect(mocks.alerts).toHaveBeenCalledTimes(1);
  expect(mocks.op).toHaveBeenCalledWith("cron_hourly", false, "STEP_FAILED");
});
it("does not dispatch monthly monitoring from the minute worker", async () => {
  await handle(request("synthetic-service"), "audit-worker");
  expect(mocks.rpc).not.toHaveBeenCalled();
  expect(mocks.run.mock.calls.map((c) => c[0])).toEqual(["audit-worker", "chart-review"]);
});