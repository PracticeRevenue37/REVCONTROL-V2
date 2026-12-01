import { describe, it, expect } from "vitest";
import { isTestTaxId, isValidNpiOrTaxId, isValidTaxId, validNpi } from "../src/lib/npi";
describe("validNpi", () => {
  it("accepts a valid NPI", () => expect(validNpi("1234567893")).toBe(true));
  it("rejects a wrong check digit", () => expect(validNpi("1234567890")).toBe(false));
  it("rejects 9 digits", () => expect(validNpi("123456789")).toBe(false));
  it("rejects letters", () => expect(validNpi("12345678a3")).toBe(false));
});
describe("Test-org synthetic NPI and Tax ID rules", () => {
  it("identifies only 00 prefix as a test Tax ID (99 is a valid IRS prefix)", () => {
    expect(isTestTaxId("00-1234567")).toBe(true);
    expect(isTestTaxId("99-1234567")).toBe(false);
    expect(isTestTaxId("12-3456789")).toBe(false);
  });
  it("rejects only 00 Tax IDs in real orgs, accepts 99 in real orgs, and accepts any 9 digits in Test orgs", () => {
    expect(isValidTaxId("00-1234567", true)).toBe(true);
    expect(isValidTaxId("99-7654321", true)).toBe(true);
    expect(isValidTaxId("12-3456789", true)).toBe(true);
    expect(isValidTaxId("00-1234567", false)).toBe(false);
    expect(isValidTaxId("99-7654321", false)).toBe(true);
    expect(isValidTaxId("12-3456789", false)).toBe(true);
  });
  it("accepts check-digit-valid NPIs and rejects bad check digits even in Test orgs", () => {
    expect(isValidNpiOrTaxId("1234567893", true)).toBe(true);
    expect(isValidNpiOrTaxId("1290554124", true)).toBe(true);
    expect(isValidNpiOrTaxId("1234567890", true)).toBe(false);
    expect(isValidNpiOrTaxId("00-1234567", true)).toBe(true);
    expect(isValidNpiOrTaxId("00-1234567", false)).toBe(false);
    expect(isValidNpiOrTaxId("99-1234567", false)).toBe(true);
  });
});
