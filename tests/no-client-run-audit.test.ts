// bun test tests/no-client-run-audit.test.ts
// The browser must never call the run-audit service directly; it goes through audit-action.
import { expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : /\.(tsx?|jsx?)$/.test(n) ? [p] : [];
  });
}

test("no frontend source file calls run-audit", () => {
  const offenders = files(join(import.meta.dir, "..", "src"))
    .filter((f) => !f.includes("/backend/"))
    .filter((f) => /["'`]run-audit["'`]|functions\/v1\/run-audit/.test(readFileSync(f, "utf8")));
  expect(offenders).toEqual([]);
});

test("no frontend source file contains a service-role key reference", () => {
  const offenders = files(join(import.meta.dir, "..", "src"))
    .filter((f) => !f.includes("/backend/"))
    .filter((f) => !f.includes("integrations/supabase"))
    .filter((f) => !f.includes("/routes/api/")) // server-only HTTP routes, never bundled for the browser
    .filter((f) => /SERVICE_ROLE|sb_secret_/.test(readFileSync(f, "utf8")));
  expect(offenders).toEqual([]);
});
