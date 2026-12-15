import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("manual migration journal synchronization", () => {
 it.each([
  ["docs/0194_retention_purge.sql", "docs/0194_RETENTION_PURGE_RUN.sql", 1797251492601],
  ["docs/0195_real_practice_features.sql", "docs/0195_REAL_PRACTICE_FEATURES_RUN.sql", 1797337892601],
  ["docs/0196_leie_first_load.sql", "docs/0196_LEIE_FIRST_LOAD_RUN.sql", 1797424292601],
  ["docs/0197_plan_limit_message.sql", "docs/0197_PLAN_LIMIT_MESSAGE_RUN.sql", 1797510692601],
  ["docs/0198_tier2_finding_rules.sql", "docs/0198_TIER2_FINDING_RULES_RUN.sql", 1797597092601],
 ])("journals the exact body bytes for %s", (bodyPath, runPath, when) => {
  const body = readFileSync(String(bodyPath), "utf8"); const run = readFileSync(String(runPath), "utf8");
  const sha = createHash("sha256").update(body).digest("hex");
  expect(run).toContain(body);
  expect(run).toMatch(new RegExp(`VALUES \\('${sha}',\\s*${when}\\)`));
 });
 it("classifies every practice-scoped table in generated types before purge", () => {
  const types = readFileSync("src/integrations/supabase/types.ts", "utf8").replace(/\r\n/g, "\n");
  const inventory = readFileSync("docs/0194_retention_purge.sql", "utf8").split("IF NOT t=ANY(ARRAY[")[1]?.split("]) THEN")[0] ?? "";
  const tables = types.split("    Views:")[0].split("    Tables:")[1] ?? "";
  const chunks = tables.split(/^      ([a-z0-9_]+): \{/gm);
  const names: string[] = [];
  for (let i = 1; i < chunks.length; i += 2) if (/org_id:/.test(chunks[i + 1] ?? "")) names.push(chunks[i]!);
  expect(names.length).toBeGreaterThan(70);
  for (const name of names) expect(inventory).toContain(`'${name}'`);
 });
});
