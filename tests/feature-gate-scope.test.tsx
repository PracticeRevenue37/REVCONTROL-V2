import { beforeEach, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
const mocks = vi.hoisted(() => ({ rpc: vi.fn(), pending: [] as Promise<unknown>[] }));
vi.mock("@/lib/auth", () => ({ useAuth: () => ({ ctx: { org_id: "context-practice" } }) }));
vi.mock("@/lib/api", () => ({ rpc: mocks.rpc }));
vi.mock("@/lib/hooks", () => ({ useAsync: (fn: () => Promise<unknown>) => {
  mocks.pending.push(fn()); return { data: false };
} }));
import { FeatureGate } from "@/components/product/FeatureGate";
beforeEach(() => { vi.clearAllMocks(); mocks.pending = []; mocks.rpc.mockResolvedValue(false); });
it.each([
  [{ orgId: "selected-practice" }, "selected-practice"],
  [{}, "context-practice"],
  [{ orgId: null }, null],
])("checks the selected organization without changing omitted/global scope", async (props, expected) => {
  renderToStaticMarkup(<FeatureGate flag="recovery_autopilot" {...props}>Hidden</FeatureGate>);
  await Promise.all(mocks.pending);
  expect(mocks.rpc).toHaveBeenCalledWith("feature_enabled", { p_flag: "recovery_autopilot", p_org: expected });
});