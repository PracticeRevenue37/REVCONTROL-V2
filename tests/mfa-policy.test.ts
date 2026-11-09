import { describe, expect, it } from "vitest";
import {
  canTurnOffTwoStep,
  needsCodeScreen,
  PENDING_SETUP_MS,
  RECOVERY_CODE_COUNT,
} from "../src/lib/mfa-policy";

// eslint-disable-next-line @typescript-eslint/no-unused-vars
const _mem = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
};

describe("two-step sign-in rules (PRD 13.2)", () => {
  it("practice user with two-step off is not asked for a code", () => {
    expect(needsCodeScreen("practice_owner", { currentLevel: "aal1", nextLevel: "aal1" })).toBe(
      false,
    );
  });
  it("practice user with two-step on is asked for a code", () => {
    expect(needsCodeScreen("practice_member", { currentLevel: "aal1", nextLevel: "aal2" })).toBe(
      true,
    );
  });
  it("staff are always asked, even without an authenticator yet", () => {
    for (const r of ["admin", "coder", "sales"] as const)
      expect(needsCodeScreen(r, { currentLevel: "aal1", nextLevel: "aal1" })).toBe(true);
  });
  it("nobody is asked again after entering the code", () => {
    expect(needsCodeScreen("admin", { currentLevel: "aal2", nextLevel: "aal2" })).toBe(false);
  });
  it("staff cannot turn two-step off; practice users can", () => {
    expect(canTurnOffTwoStep("admin")).toBe(false);
    expect(canTurnOffTwoStep("coder")).toBe(false);
    expect(canTurnOffTwoStep("sales")).toBe(false);
    expect(canTurnOffTwoStep("practice_owner")).toBe(true);
  });
  it("pending QR setups last 10 minutes", () => {
    expect(PENDING_SETUP_MS).toBe(600_000);
  });
  it("10 recovery codes are issued", () => {
    expect(RECOVERY_CODE_COUNT).toBe(10);
  });
});

import { canTurnOffTwoStep as offSw, needsCodeScreen as codeSw } from "../src/lib/mfa-policy";
describe("staff two-step switch", () => {
  it("staff can turn off only when the requirement is Off", () => {
    expect(offSw("admin", true)).toBe(false);
    expect(offSw("admin", false)).toBe(true);
  });
  it("staff without an authenticator skip the code screen only when Off", () => {
    const aal = { currentLevel: "aal1", nextLevel: "aal1" };
    expect(codeSw("coder", aal, true)).toBe(true);
    expect(codeSw("coder", aal, false)).toBe(false);
  });
});
