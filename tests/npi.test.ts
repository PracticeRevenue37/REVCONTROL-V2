import { describe, it, expect } from "vitest";
import { validNpi } from "../src/lib/npi";
describe("validNpi", () => {
  it("accepts a valid NPI", () => expect(validNpi("1234567893")).toBe(true));
  it("rejects a wrong check digit", () => expect(validNpi("1234567890")).toBe(false));
  it("rejects 9 digits", () => expect(validNpi("123456789")).toBe(false));
  it("rejects letters", () => expect(validNpi("12345678a3")).toBe(false));
});
