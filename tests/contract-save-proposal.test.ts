import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const folder = "docs/reviews/2026-11-20-contract-save-coder-access/";
const definition = (file: string) => {
  const sql = readFileSync(folder + file, "utf8");
  const body = sql.split("EXECUTE $definition$")[1]?.split(";$definition$;")[0];
  if (!body) throw new Error("Missing proposed function definition");
  return body;
};
const fix = definition("fix.sql");
const undo = definition("undo.sql");
const roles = fix.match(/current_app_role\(\) NOT IN\(([^)]+)\)/)?.[1]?.match(/'([^']+)'/g)?.map((role) => role.slice(1, -1));

it.each([
  ["practice_owner", true],
  ["practice_member", false],
  ["coder", false],
  ["sales", false],
  ["admin", true],
] as const)("contract_save proposed eligibility for %s is %s", (role, eligible) => {
  expect(roles).toBeDefined();
  expect(roles?.includes(role)).toBe(eligible);
});

it("changes only coder save eligibility and restores the captured body on undo", () => {
  expect(fix).toBe(undo.replace("current_app_role() NOT IN('practice_owner','admin','coder')", "current_app_role() NOT IN('practice_owner','admin')"));
  expect(fix).toContain("PERFORM security_require_step_up()");
  expect(fix).toContain("INSERT INTO audit_log(actor_id,org_id,action,entity,entity_id)");
});