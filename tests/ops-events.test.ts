import { describe, expect, it } from "vitest";
import { nextHourly } from "../src/backend/fns/_shared/ops-events.server";

describe("hourly job next run (:17 UTC)", () => {
  it("is later the same hour before :17", () => {
    expect(nextHourly(17, new Date("2026-10-15T08:05:00Z"))).toBe("2026-10-15T08:17:00.000Z");
  });
  it("rolls to the next hour at or after :17", () => {
    expect(nextHourly(17, new Date("2026-10-15T08:17:30Z"))).toBe("2026-10-15T09:17:00.000Z");
  });
});
