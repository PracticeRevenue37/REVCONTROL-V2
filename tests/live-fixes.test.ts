import { describe, expect, it } from "vitest";
import { appealTotals, roundCents } from "@/lib/appeals/totals";
import { pipelineTotal, visibleOrganizations } from "@/lib/admin/pipeline";

describe("live-testing fixes", () => {
  it("appeals total rounds once after summing, like the audit (not per row)", () => {
    // Three lines whose per-row 50% estimates each round up: 0.005 -> 0.01 each = 0.03, audit gives round(0.03*0.5... )
    const rows = [0.01, 0.01, 0.01].map((expected) => ({
      expected,
      rate: 0.5,
      default_rate: 0.5,
      standard_estimate: 0.01,
    }));
    expect(appealTotals(rows).standard).toBe(0.02); // round(0.03 x 0.5) = 0.015 -> 0.02, not 0.03
    expect(roundCents(2162.474)).toBe(2162.47);
    expect(roundCents(0.015)).toBe(0.02);
  });
  it("timely filing lines are not counted in the appeals total", () => {
    expect(
      appealTotals([
        { expected: 100, rate: 0.5, default_rate: 0.5, standard_estimate: null },
        { expected: 91, rate: 0.5, default_rate: 0.5, standard_estimate: 45.5 },
      ]).standard,
    ).toBe(45.5);
  });
  it("lead pipeline total leaves test practices out by default", () => {
    const rows = [
      { headline_usd: 26000, is_test: true },
      { headline_usd: 809, is_test: false },
    ];
    expect(pipelineTotal(rows, false)).toEqual({ leads: 1, total: 809 });
    expect(pipelineTotal(rows, true)).toEqual({ leads: 2, total: 26809 });
  });
  const testPractices = ["QA tester", "Practice revenue management inc", "Summit Dermatology Partners"].map(name => ({ name, is_test: true }));
  it("excludes every test organization from visible rows when unticked", () => {
    expect(visibleOrganizations(testPractices, false)).toEqual([]);
  });
  it("includes all three test organizations when ticked", () => {
    expect(visibleOrganizations(testPractices, true).map(row => row.name)).toEqual(["QA tester", "Practice revenue management inc", "Summit Dermatology Partners"]);
  });
  it("preserves non-test rows while excluding test rows", () => {
    const practice = { name: "Synthetic client", is_test: false };
    expect(visibleOrganizations([...testPractices, practice], false)).toEqual([practice]);
  });
});

import { contentSecurityPolicy } from "@/lib/security-headers";
describe("host-injected analytics", () => {
  it("published pages only run our own nonced scripts (strict-dynamic)", () => {
    expect(contentSecurityPolicy(undefined, "abc")).toContain("'nonce-abc' 'sha256");
    expect(contentSecurityPolicy(undefined, "abc")).toContain("'strict-dynamic'");
    expect(contentSecurityPolicy(undefined, "abc", true)).not.toContain("'strict-dynamic'");
  });
});
