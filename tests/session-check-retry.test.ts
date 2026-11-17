import { describe, expect, it } from "vitest";
import { AUTO_SIGN_OUT_SCOPE, sessionCheckStep } from "../src/lib/security-policy";

const err = { error: true, valid: false };
describe("session validity check", () => {
  it("one error does not sign out", () => {
    expect(sessionCheckStep(0, err)).toEqual({ errors: 1, signOut: false });
  });
  it("four errors in a row sign out; a success in between resets the count", () => {
    let n = 0;
    for (let i = 0; i < 3; i++) n = sessionCheckStep(n, err).errors;
    expect(sessionCheckStep(n, { error: false, valid: true })).toEqual({ errors: 0, signOut: false });
    expect(sessionCheckStep(n, err)).toEqual({ errors: 4, signOut: true });
  });
  it("automatic sign-outs use local scope", () => {
    expect(AUTO_SIGN_OUT_SCOPE).toBe("local");
    expect(sessionCheckStep(0, { error: false, valid: false }).signOut).toBe(true);
  });
});
