import { expect, it } from "vitest";
import { dispatchMonitoring } from "@/lib/monitoring-dispatch";
it.each(["not_due", "busy", "already_completed"] as const)("records %s without exposing extra fields", async (status) => {
  expect(await dispatchMonitoring(async () => ({ data: { status, secret: "must not escape" }, error: null }))).toEqual({ status });
});
it("records only nonnegative integer completed run counts", async () => {
  expect(await dispatchMonitoring(async () => ({ data: { status: "completed", runs: 2 }, error: null }))).toEqual({ status: "completed", runs: 2 });
  expect(await dispatchMonitoring(async () => ({ data: { status: "completed", runs: -1 }, error: null }))).toEqual({ status: "failed", code: "MONITORING_RESULT_INVALID" });
});
it("skips only the specifically missing dispatch endpoint", async () => {
  expect(await dispatchMonitoring(async () => ({ data: null, error: { code: "PGRST202", message: "Could not find the function public.monitoring_dispatch_due without parameters in the schema cache" } }))).toEqual({ status: "not installed" });
  expect(await dispatchMonitoring(async () => ({ data: null, error: { code: "42883", message: "missing private dependency" } }))).toEqual({ status: "failed", code: "MONITORING_DISPATCH_FAILED" });
});
it("sanitizes permission and thrown failures", async () => {
  expect(await dispatchMonitoring(async () => ({ data: null, error: { code: "42501", message: "private detail" } }))).toEqual({ status: "failed", code: "MONITORING_DISPATCH_FAILED" });
  expect(await dispatchMonitoring(async () => { throw new Error("private detail"); })).toEqual({ status: "failed", code: "MONITORING_DISPATCH_FAILED" });
});