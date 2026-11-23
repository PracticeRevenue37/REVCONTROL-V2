import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const folder = "docs/reviews/2026-11-23-contract-activate-coder-access/";
const fixSql = readFileSync(folder + "fix.sql", "utf8");
const undoSql = readFileSync(folder + "undo.sql", "utf8");
const definition = (sql: string) => {
  const body = sql.split("EXECUTE $definition$")[1]?.split(";$definition$;")[0];
  if (!body) throw new Error("Missing proposed activation definition");
  return body + "\n";
};
const fix = definition(fixSql);
const undo = definition(undoSql);
const roles = fix.match(/current_app_role\(\) NOT IN\(([^)]+)\)/)?.[1]
  ?.match(/'([^']+)'/g)?.map((role) => role.slice(1, -1));
const md5 = (text: string) => createHash("md5").update(text).digest("hex");

it.each([
  ["practice_owner", true],
  ["practice_member", false],
  ["coder", false],
  ["sales", false],
  ["admin", true],
] as const)("proposed contract activation eligibility for %s is %s", (role, eligible) => {
  expect(roles).toBeDefined();
  expect(roles?.includes(role)).toBe(eligible);
});

it("changes only coder activation eligibility and preserves scope, verification and logging", () => {
  expect(fix).toBe(undo.replace("NOT IN('practice_owner','admin','coder')", "NOT IN('practice_owner','admin')"));
  expect(fix).toContain("NOT scrub_can_access(c.org_id)");
  expect(fix).toContain("PERFORM security_require_step_up()");
  expect(fix).toContain("INSERT INTO audit_log(actor_id,org_id,action,entity,entity_id)");
  expect(fix).toContain("UPDATE payer_contracts SET active=true WHERE id=p_id AND NOT active");
});

it("pairs the captured baseline and proposed definition with the SQL MD5 guards", () => {
  expect(md5(undo)).toBe("65d9e0451462aab02d60b6f72d1233aa");
  expect(md5(fix)).toBe("75b6d9cc3ed6eb2c4aeec785f9d9570b");
  expect(fixSql.indexOf("'65d9e0451462aab02d60b6f72d1233aa'")).toBeLessThan(fixSql.indexOf("EXECUTE $definition$"));
  expect(fixSql.indexOf("'75b6d9cc3ed6eb2c4aeec785f9d9570b'")).toBeGreaterThan(fixSql.indexOf("EXECUTE $definition$"));
  expect(undoSql.indexOf("'75b6d9cc3ed6eb2c4aeec785f9d9570b'")).toBeLessThan(undoSql.indexOf("EXECUTE $definition$"));
  expect(undoSql.indexOf("'65d9e0451462aab02d60b6f72d1233aa'")).toBeGreaterThan(undoSql.indexOf("EXECUTE $definition$"));
});