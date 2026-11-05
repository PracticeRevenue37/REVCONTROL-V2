import { describe, expect, it } from "vitest";
import set from "./fixtures/tier2_2e95da86_notes.json";
import { DEFAULT_ANTHROPIC_MODEL } from "../src/backend/fns/_shared/ai-models";

describe("Tier 2 model-comparison fixture", () => {
  it("has all 20 synthetic notes with the banner", () => {
    expect(set.encounters).toHaveLength(20);
    for (const e of set.encounters) expect(e.note).toContain("SYNTHETIC TEST DATA");
  });
  it("uses the agreed targets: E/M 90%, procedures 95%", () => {
    expect(set.targets).toEqual({ em_pct: 90, procedure_pct: 95 });
  });
  it("expects 17 E/M answers (3 procedure-only controls have none)", () => {
    expect(set.encounters.filter((e) => e.expected.em).length).toBe(17);
  });
  it("built-in default model is one named setting", () => {
    expect(DEFAULT_ANTHROPIC_MODEL).toBe("claude-sonnet-4-5");
  });
});
