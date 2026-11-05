import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GATEWAY_MODEL } from "../src/backend/fns/_shared/ai-models";

const sql = readFileSync("drizzle/migrations/0120_ai_gateway_model_retirement.sql", "utf8");

describe("gateway model setting", () => {
  it("Audit Guide and appeal letters read the single setting", () => {
    for (const f of ["src/routes/api/assistant.ts", "src/backend/fns/appeals.server.ts"]) {
      const src = readFileSync(f, "utf8");
      expect(src).toContain("GATEWAY_MODEL");
      expect(src).not.toMatch(/anthropic\/claude-/);
    }
  });
  it("retirement watch covers the gateway model, not before 30 Jun 2027", () => {
    expect(sql).toContain(`"${GATEWAY_MODEL}":"Audit Guide, appeal letters"`);
    expect(sql).toContain(`"${GATEWAY_MODEL}":"2027-06-30"`);
  });
});
