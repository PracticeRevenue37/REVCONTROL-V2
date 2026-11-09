import { describe, expect, it } from "vitest";
import { canRemoveSummitDemo, SUMMIT_DEMO_ORG } from "@/lib/summit-demo";

describe("Summit demo removal eligibility", () => {
  it("permits the designated Test practice for an admin", () => {
    expect(canRemoveSummitDemo({ id: SUMMIT_DEMO_ORG, is_test: true }, "admin")).toBe(true);
  });
  it("refuses a non-Test practice even at the designated ID", () => {
    expect(canRemoveSummitDemo({ id: SUMMIT_DEMO_ORG, is_test: false }, "admin")).toBe(false);
  });
  it("refuses every other practice", () => {
    expect(canRemoveSummitDemo({ id: "another-practice", is_test: true }, "admin")).toBe(false);
  });
  it("refuses practice owners, members, coders and sales", () => {
    for (const role of ["practice_owner", "practice_member", "coder", "sales", undefined]) {
      expect(canRemoveSummitDemo({ id: SUMMIT_DEMO_ORG, is_test: true }, role)).toBe(false);
    }
  });
});
