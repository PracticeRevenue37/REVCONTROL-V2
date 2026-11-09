import { describe, expect, it } from "vitest";
import set from "./fixtures/tier2_2e95da86_notes.json";
import { activePrompt } from "../src/backend/fns/_shared/ai-models";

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
  it("execution resolves the active chart prompt rather than a hardcoded model", async () => {
    const q = {
      select: () => q,
      eq: () => q,
      maybeSingle: async () => ({
        data: { id: "synthetic", body: "", model: "claude-sonnet-4-5", version: 1 },
      }),
    };
    expect((await activePrompt({ from: () => q } as never, "chart_review"))?.model).toBe(
      "claude-sonnet-4-5",
    );
  });
});
