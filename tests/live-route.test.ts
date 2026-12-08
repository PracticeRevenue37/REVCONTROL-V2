import { afterEach, expect, it, vi } from "vitest";
import { Route } from "@/routes/api/public/live";

afterEach(() => vi.unstubAllGlobals());

it("returns 200 and ok without any outbound service call", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Services unavailable")));
  const handlers = Route.options.server?.handlers;
  if (!handlers || typeof handlers === "function" || typeof handlers.GET !== "function")
    throw new Error("Missing liveness GET handler");
  const response = await handlers.GET({} as Parameters<typeof handlers.GET>[0]);
  if (!(response instanceof Response)) throw new Error("Expected a response");
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ ok: true });
  expect(fetch).not.toHaveBeenCalled();
});