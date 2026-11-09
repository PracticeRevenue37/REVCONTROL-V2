import { describe, expect, it } from "vitest";
import { allowControlCenter, countBuckets, percentage } from "../src/lib/admin/control-center";
describe("admin Control Center safeguards", () => {
  it("allows only admin role", () => {
    for (const role of ["practice_owner", "practice_member", "coder", "sales"])
      expect(allowControlCenter(role, "aal2", true)).toBe(false);
    expect(allowControlCenter("admin", "aal2", true)).toBe(true);
  });
  it("skips MFA only while the staff switch is off", () => {
    expect(allowControlCenter("admin", "aal1", false)).toBe(true);
    expect(allowControlCenter("sales", "aal1", false)).toBe(false);
  });
  it("requires MFA even when admin is signed in", () => {
    expect(allowControlCenter("admin", "aal1", true)).toBe(false);
    expect(allowControlCenter("admin", undefined, true)).toBe(false);
  });
  it("keeps missing outcomes distinct from zero success", () => {
    expect(percentage(0, 0)).toBeNull();
    expect(percentage(0, 4)).toBe(0);
    expect(percentage(3, 4)).toBe(75);
  });
  it("counts only records inside the requested time buckets", () => {
    expect(
      countBuckets(
        [
          { at: "2026-10-13T09:00:00Z" },
          { at: "2026-10-13T09:15:00Z" },
          { at: "2026-10-13T09:16:00Z" },
          { at: "2026-10-13T08:59:00Z" },
          { at: "2026-10-13T09:30:00Z" },
        ],
        Date.parse("2026-10-13T09:00:00Z"),
        2,
        15 * 60 * 1000,
      ),
    ).toEqual([1, 2]);
  });
});
