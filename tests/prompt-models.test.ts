import { expect, it } from "vitest";
import { modelLifecycles, validateNewPrompt } from "../src/lib/prompt-models";

it("allows Sonnet5.5 only for inactive new versions", () => {
  expect(validateNewPrompt("claude-sonnet-5-5", false)).toBe(true);
  expect(validateNewPrompt("claude-sonnet-5-5", true)).toBe(false);
  expect(validateNewPrompt("claude-sonnet-4-5", false)).toBe(false);
  expect(validateNewPrompt("unlisted-model", false)).toBe(false);
});
it("records the confirmed hard retirement and earliest bound separately", () => {
  expect(modelLifecycles["claude-sonnet-4-5"]).toEqual({ date: "2026-11-30", kind: "retirement" });
  expect(modelLifecycles["claude-sonnet-5-5"]).toEqual({ date: "2027-09-28", kind: "earliest" });
});
