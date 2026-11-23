import { describe, expect, it } from "vitest";
import {
  loginProtection,
  recentVerification,
  requiresInternalMfa,
  sessionExpired,
  validNewPassword,
} from "../src/lib/security-policy";
describe("authentication policy", () => {
  it("requires MFA for admin coder and sales only", () => {
    for (const role of ["admin", "coder", "sales"]) expect(requiresInternalMfa(role)).toBe(true);
    for (const role of ["practice_owner", "practice_member"])
      expect(requiresInternalMfa(role)).toBe(false);
  });
  it("requires twelve characters for new passwords", () => {
    expect(validNewPassword("a".repeat(6))).toBe(false);
    expect(validNewPassword("a".repeat(8))).toBe(false);
    expect(validNewPassword("a".repeat(11))).toBe(false);
    expect(validNewPassword("a".repeat(12))).toBe(true);
    expect(validNewPassword("a".repeat(128))).toBe(true);
    expect(validNewPassword("a".repeat(129))).toBe(false);
  });
  it("requires a challenge and progressive delays after five failures", () => {
    expect(loginProtection(4)).toEqual({ captcha: false, locked: false, delaySeconds: 0 });
    expect(loginProtection(5)).toEqual({ captcha: true, locked: false, delaySeconds: 2 });
    expect(loginProtection(6).delaySeconds).toBe(4);
  });
  it("locks after ten failures", () => {
    expect(loginProtection(9).locked).toBe(false);
    expect(loginProtection(10).locked).toBe(true);
  });
  it("ends sessions at twelve hours without resetting on refresh", () => {
    expect(sessionExpired(1000, 1000 + 12 * 60 * 60_000 - 1)).toBe(false);
    expect(sessionExpired(1000, 1000 + 12 * 60 * 60_000)).toBe(true);
  });
  it("expires step-up verification at five minutes", () => {
    expect(recentVerification(1000, 1000 + 5 * 60_000 - 1)).toBe(true);
    expect(recentVerification(1000, 1000 + 5 * 60_000)).toBe(false);
    expect(recentVerification(2000, 1000)).toBe(false);
  });
});
