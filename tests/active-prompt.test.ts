import { expect, it } from "vitest";
import { activePrompt } from "../src/backend/fns/_shared/ai-models";
it("missing or failed active-prompt reads fail closed without a model fallback", async () => {
  for (const result of [
    { data: null },
    { data: { model: "claude-sonnet-5-5" }, error: { code: "08006" } },
    { data: { model: "" } },
  ]) {
    const q = { select: () => q, eq: () => q, maybeSingle: async () => result };
    expect(await activePrompt({ from: () => q } as never, "narrative")).toBe(null);
  }
});
