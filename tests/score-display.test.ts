import { expect, it } from "vitest";
import { scoreDisplayBand } from "../src/lib/score-display";

it("shows good at 8.5/10, matching the 85+ overall target", () => {
  expect(scoreDisplayBand(8.5)).toBe("on_target");
  expect(scoreDisplayBand(8.4)).toBe("watch");
});
it("shows fair at 6/10 and at risk below it", () => {
  expect(scoreDisplayBand(6)).toBe("watch");
  expect(scoreDisplayBand(5.9)).toBe("critical");
});
it("shows data needed rather than at risk for a missing score", () => {
  expect(scoreDisplayBand(null)).toBe("no_data");
});