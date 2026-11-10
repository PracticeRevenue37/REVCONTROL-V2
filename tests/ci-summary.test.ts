import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
// Exercise the actual privileged workflow logic without importing PR code there.
const workflow = readFileSync(".github/workflows/ci.yml", "utf8");
const match = workflow.match(/function ciPassed\(needs, promptRequired\) \{[\s\S]*?\n\s*\}/);
if (!match) throw new Error("CI summary gate missing");
const ciPassed = runInNewContext(`(${match[0]})`);
const good = {
  checks: { result: "success" },
  database: { result: "success" },
  e2e: { result: "success" },
  changes: { result: "success" },
  "ai-regression": { result: "skipped" },
};
it("fails when required database tests are skipped", () =>
  expect(ciPassed({ ...good, database: { result: "skipped" } }, false)).toBe(false));
it("fails cancelled staging journeys", () =>
  expect(ciPassed({ ...good, e2e: { result: "cancelled" } }, false)).toBe(false));
it("allows AI not required only when change detection succeeds", () =>
  expect(ciPassed(good, false)).toBe(true));
it("requires AI success for prompt changes", () => expect(ciPassed(good, true)).toBe(false));
it("keeps the configured formatting rule enforced in the PR lint command", () => {
  expect(workflow).not.toContain("prettier/prettier: off");
  expect(workflow).toContain("bunx eslint $files");
});
