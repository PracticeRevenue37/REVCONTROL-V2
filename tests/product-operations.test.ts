import { describe, it, expect } from "vitest";
import { flagMatches, productFlagDefaultOn } from "../src/lib/product-operations";
describe("organization feature flags", () => {
  const flag = {
    flag: "feedback",
    enabled: true,
    rollout_percent: 0,
    organization_allow_list: ["practice-one"],
  };
  it("0% allows only the named practice", () => {
    expect(flagMatches(flag, "practice-one", 99)).toBe(true);
    expect(flagMatches(flag, "practice-two", 0)).toBe(false);
  });
  it("disabled overrides allow list", () => {
    expect(flagMatches({ ...flag, enabled: false }, "practice-one", 0)).toBe(false);
  });
  it("rollout boundary is stable and exclusive", () => {
    expect(flagMatches({ ...flag, rollout_percent: 50 }, "practice-two", 49)).toBe(true);
    expect(flagMatches({ ...flag, rollout_percent: 50 }, "practice-two", 50)).toBe(false);
  });
  it("missing flag fails off in client evaluator", () => {
    expect(flagMatches(null, "practice-one", 0)).toBe(false);
  });
  it("rejects invalid rollout buckets rather than widening access", () => {
    for (const bucket of [-1, 100, 0.5, NaN])
      expect(flagMatches({ ...flag, rollout_percent: 100 }, "practice-two", bucket)).toBe(false);
  });
  it("billing and new recovery features stay default off", () => {
    for (const name of ["billing", "quick_wins", "recovery_autopilot", "overturn_rate_suggestions", "education_log"])
      expect(productFlagDefaultOn(name)).toBe(false);
  });
  it("chart review missing-row defaults are ON with full rollout and no allow-list", () => {
    const name = "chart_review_ai";
    const missing = { flag: name, enabled: productFlagDefaultOn(name), rollout_percent: productFlagDefaultOn(name) ? 100 : 0, organization_allow_list: [] };
    expect(missing).toEqual({ flag: "chart_review_ai", enabled: true, rollout_percent: 100, organization_allow_list: [] });
    expect(flagMatches({ ...missing, enabled: false }, "practice-one", 0)).toBe(false);
  });
});
