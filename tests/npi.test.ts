import { describe, it, expect } from "vitest";
import { isTestTaxId, isValidNpiOrTaxId, isValidTaxId, validNpi } from "../src/lib/npi";
describe("validNpi", () => {
  it("accepts a valid NPI", () => expect(validNpi("1234567893")).toBe(true));
  it("rejects a wrong check digit", () => expect(validNpi("1234567890")).toBe(false));
  it("rejects 9 digits", () => expect(validNpi("123456789")).toBe(false));
  it("rejects letters", () => expect(validNpi("12345678a3")).toBe(false));
});
describe("Test-org synthetic NPI and Tax ID rules", () => {
  it("identifies 00 and 99 prefix Tax IDs", () => {
    expect(isTestTaxId("00-1234567")).toBe(true);
    expect(isTestTaxId("99-1234567")).toBe(true);
    expect(isTestTaxId("12-3456789")).toBe(false);
  });
  it("accepts 00/99 Tax IDs in Test organizations only", () => {
    expect(isValidTaxId("00-1234567", true)).toBe(true);
    expect(isValidTaxId("99-7654321", true)).toBe(true);
    expect(isValidTaxId("00-1234567", false)).toBe(false);
    expect(isValidTaxId("99-7654321", false)).toBe(false);
    expect(isValidTaxId("12-3456789", false)).toBe(true);
  });
  it("accepts check-digit-valid NPIs and rejects bad check digits even in Test orgs", () => {
    expect(isValidNpiOrTaxId("1234567893", true)).toBe(true);
    expect(isValidNpiOrTaxId("1234567890", true)).toBe(false);
    expect(isValidNpiOrTaxId("00-1234567", true)).toBe(true);
    expect(isValidNpiOrTaxId("00-1234567", false)).toBe(false);
  });
});
