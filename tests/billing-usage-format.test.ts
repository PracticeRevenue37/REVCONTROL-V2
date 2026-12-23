import { describe, expect, it } from "vitest";
import { usageLine } from "@/lib/billing";

describe("billing usage numbers use one format", () => {
  it("formats used and limit with thousands separators", () => {
    expect(usageLine(0, 2500, "none")).toBe("0 of 2,500 (within limit)");
    expect(usageLine(2500, 5000, "warn80")).toBe("2,500 of 5,000 (over 80%)");
    expect(usageLine(2500, 2500, "limit")).toBe("2,500 of 2,500 (limit reached)");
  });

  it("formats an unlimited count the same way", () => {
    expect(usageLine(12345, null, "none")).toBe("12,345");
  });
});
