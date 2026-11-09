import { describe, expect, it } from "vitest";
import { normalizeAppearance, resolvedTheme } from "../src/lib/appearance";
describe("appearance preferences", () => {
  it("offers light, dark and system", () => {
    expect(resolvedTheme("light", true)).toBe("light");
    expect(resolvedTheme("dark", false)).toBe("dark");
    expect(resolvedTheme("system", true)).toBe("dark");
    expect(resolvedTheme("system", false)).toBe("light");
  });
  it("retains density, motion and tour preferences", () => {
    expect(
      normalizeAppearance({ theme: "dark", density: "compact", reduceMotion: true, tours: false }),
    ).toEqual({ theme: "dark", density: "compact", reduceMotion: true, tours: false });
  });
  it("normalizes invalid saved preferences safely", () => {
    expect(normalizeAppearance({ theme: "invalid", density: "invalid" })).toEqual({
      theme: "system",
      density: "comfortable",
      reduceMotion: false,
      tours: true,
    });
  });
});
