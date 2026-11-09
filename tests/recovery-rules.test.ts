import { describe, expect, it } from "vitest";
import { NEXT_STATUS } from "@/lib/recovery/types";

describe("recovery ledger status rules", () => {
  it("closed lines can only be reopened as in progress", () => {
    expect(NEXT_STATUS.recovered).toEqual(["in_progress"]);
    expect(NEXT_STATUS.written_off).toEqual(["in_progress"]);
    expect(NEXT_STATUS.not_pursued).toEqual(["in_progress"]);
  });
  it("identified lines can move to every other status", () => {
    expect(NEXT_STATUS.identified.sort()).toEqual([
      "in_progress",
      "not_pursued",
      "recovered",
      "written_off",
    ]);
  });
});
