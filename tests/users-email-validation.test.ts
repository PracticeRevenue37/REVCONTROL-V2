import { describe, expect, it } from "vitest";
import { isValidEmail } from "../src/pages/admin/Users";
import { isValidEmail as sharedIsValidEmail } from "../src/lib/format";

describe("DEF-05: Users invite/reset/unlock email validation", () => {
  it("shares the same validator between Admin Users and Practice Settings Team", () => {
    expect(isValidEmail).toBe(sharedIsValidEmail);
  });

  it("rejects empty, whitespace, and malformed emails", () => {
    expect(isValidEmail("")).toBe(false);
    expect(isValidEmail("   ")).toBe(false);
    expect(isValidEmail("not-an-email")).toBe(false);
    expect(isValidEmail("user@")).toBe(false);
    expect(isValidEmail("user@domain")).toBe(false);
    expect(isValidEmail("user@domain.c")).toBe(false);
    expect(isValidEmail("user name@domain.com")).toBe(false);
  });

  it("accepts valid email addresses with surrounding whitespace", () => {
    expect(isValidEmail("qa@example.com")).toBe(true);
    expect(isValidEmail("  user+test@clinic.org  ")).toBe(true);
  });
});