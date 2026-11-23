import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GATEWAY_MODEL } from "../src/backend/fns/_shared/ai-models";

const sql = readFileSync("drizzle/migrations/0120_ai_gateway_model_retirement.sql", "utf8");

describe("gateway model setting", () => {
  it("Audit Guide reads the same active narrative model as the executive summary", () => {
    for (const f of ["src/routes/api/assistant.ts"]) {
      const src = readFileSync(f, "utf8");
      expect(src).toContain('activePrompt(supabaseAdmin, "narrative")');
      expect(src).toContain('process.env["ANTHROPIC_API_KEY"]');
      expect(src).toContain("anthropic(prompt.model)");
      expect(src).not.toContain("ai.gateway.lovable.dev");
      expect(src).not.toContain("GATEWAY_MODEL");
      expect(src).not.toMatch(/anthropic\/claude-/);
    }
  });
  it("retirement watch covers the gateway model, not before 30 Jun 2027", () => {
    expect(sql).toContain(`"${GATEWAY_MODEL}":"Audit Guide, appeal letters"`);
    expect(sql).toContain(`"${GATEWAY_MODEL}":"2027-06-30"`);
  });
});
