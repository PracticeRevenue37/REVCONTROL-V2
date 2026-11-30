import { describe, expect, it } from "vitest";
import { currentBaa } from "../src/lib/baa-current";

const old = { id: "old", baa_version: "2026-09", signed_at: "2026-10-23T15:01:56Z" };
const current = {
  id: "current",
  baa_version: "2026-11-30",
  signed_at: "2026-11-30T12:01:19Z",
};

describe("current BAA identity", () => {
  it("selects the November 30 agreement and its actual signing date in either order", () => {
    for (const rows of [
      [old, current],
      [current, old],
    ]) {
      expect(currentBaa(rows)).toEqual(current);
      expect(currentBaa(rows)?.id).toBe("current");
      expect(currentBaa(rows)?.signed_at).toBe("2026-11-30T12:01:19Z");
    }
  });
  it("does not accept September history as current", () => {
    expect(currentBaa([old])).toBeUndefined();
    expect(currentBaa([])).toBeUndefined();
  });
  it("does not let a later legacy signing replace the current download identity", () => {
    expect(currentBaa([current, { ...old, signed_at: "2026-11-13T12:00:00Z" }])?.id).toBe(
      "current",
    );
  });
});
