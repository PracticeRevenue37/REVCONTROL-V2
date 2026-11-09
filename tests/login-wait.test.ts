import { describe, expect, it } from "vitest";
import { formatWait, loginWait, waitMessage } from "../src/lib/security-policy";

describe("sign-in progressive wait", () => {
  it("no wait for the first two wrong attempts", () => {
    expect(loginWait(1)).toBe(0);
    expect(loginWait(2)).toBe(0);
  });
  it("3 wrong attempts -> 1 minute", () => expect(loginWait(3)).toBe(60));
  it("4th attempt is allowed without a new wait", () => expect(loginWait(4)).toBe(0));
  it("5 wrong attempts -> 2 minutes", () => expect(loginWait(5)).toBe(120));
  it("6 wrong attempts -> 3 minutes", () => expect(loginWait(6)).toBe(180));
  it("7 to 9 wrong attempts -> 15 minutes each", () => {
    for (const n of [7, 8, 9]) expect(loginWait(n)).toBe(900);
  });
  it("10 wrong attempts -> locked until an admin unlocks", () => {
    expect(loginWait(10)).toBe(-1);
    expect(loginWait(11)).toBe(-1);
  });
  it("a reset counter (0) means no wait", () => expect(loginWait(0)).toBe(0));
});

describe("wait message and countdown always match", () => {
  it("formats minutes and seconds", () => {
    expect(formatWait(354)).toBe("5:54");
    expect(formatWait(60)).toBe("1:00");
    expect(formatWait(9)).toBe("0:09");
  });
  it("1 minute wait says 1 minute", () =>
    expect(waitMessage(60)).toBe("Too many attempts. Please wait 1 minute and try again."));
  it("message minutes equal the countdown rounded up, for every second of every step", () => {
    for (const total of [60, 120, 180, 900])
      for (let s = total; s > 0; s--) {
        const [m, sec] = formatWait(s).split(":").map(Number);
        const shown = Number(waitMessage(s).match(/wait (\d+) minute/)![1]);
        expect(shown).toBe(sec > 0 ? m + 1 : m);
      }
  });
});
