import { describe, expect, it } from "vitest";
import { currentAssignedCoder, decide } from "../src/backend/fns/audit-action.server";
describe("Tier 2 publication requires current coder role and assignment", () => {
  for (const role of ["sales", "practice_owner", "practice_member", null])
    it(`stale assignment cannot grant coder authority to ${role}`, () => {
      const isCoder = currentAssignedCoder(role, [{ assignment: "coder" }]);
      expect(isCoder).toBe(false);
      expect(
        decide(
          "tier2_publish",
          { isAdmin: false, isOwner: false, isCoder },
          { tier: 2, status: "scoring" },
        ),
      ).toBe("FORBIDDEN");
    });
  it("unassigned current coder is denied", () =>
    expect(currentAssignedCoder("coder", [])).toBe(false));
  it("assigned current coder retains publication permission", () =>
    expect(
      decide(
        "tier2_publish",
        {
          isAdmin: false,
          isOwner: false,
          isCoder: currentAssignedCoder("coder", [{ assignment: "coder" }]),
        },
        { tier: 2, status: "scoring" },
      ),
    ).toBeNull());
});
