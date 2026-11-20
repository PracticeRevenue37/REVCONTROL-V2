import { describe, expect, it } from "vitest";
import { parseMonthlyCharges } from "../src/components/marketing/calculator-charges";
import { SPECIALTY_LEAK_RATES } from "../src/lib/constants";

describe("calculator currency input", () => {
  it("reads $120,000 as 120000 without changing the dermatology estimate", () => {
    const amount = parseMonthlyCharges("$120,000");
    const rates = SPECIALTY_LEAK_RATES["Dermatology"];
    if (amount === null || !rates) throw new Error("Missing calculator input or rates");
    expect(amount).toBe(120000);
    expect(amount * 12 * rates[0]).toBe(86400);
    expect(amount * 12 * rates[1]).toBe(129600);
  });
  it("supports editing whole-dollar amounts", () => {
    expect(parseMonthlyCharges("$240,000")).toBe(240000);
    expect(parseMonthlyCharges("")).toBe(0);
  });
  it("rejects invalid or unsafe numeric input", () => {
    expect(parseMonthlyCharges("1e6")).toBeNull();
    expect(parseMonthlyCharges("120000.5")).toBeNull();
    expect(parseMonthlyCharges("99999999999999999")).toBeNull();
  });
});