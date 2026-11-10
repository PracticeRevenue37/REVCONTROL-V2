import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { beforeAll, expect, it } from "vitest";
import { ESLint } from "eslint";

let config: Awaited<ReturnType<ESLint["calculateConfigForFile"]>>;
beforeAll(async () => {
  config = await new ESLint().calculateConfigForFile("src/lib/api.ts");
}, 30000);

it("ESLint uses the exact project Prettier options without disabling the rule", () => {
  expect(config.rules["prettier/prettier"]).toEqual([
    2,
    JSON.parse(readFileSync(".prettierrc", "utf8")),
    { usePrettierrc: true },
  ]);
});

it("ignores only approved generated integrations and installed workspace assets", async () => {
  const eslint = new ESLint();
  const ignored = [
    "src/routeTree.gen.ts",
    "src/integrations/supabase/auth-attacher.ts",
    "src/integrations/supabase/auth-middleware.ts",
    "src/integrations/supabase/client.server.ts",
    "src/integrations/supabase/client.ts",
    "src/integrations/supabase/cron-auth.ts",
    "src/integrations/supabase/previewAuthStorage.ts",
    "src/integrations/supabase/types.ts",
    ".workspace/skills/design-taste-frontend/assets/base.js",
    ".agents/skills/example/assets/base.js",
    ".claude/skills/example/assets/base.js",
  ];
  for (const path of ignored) expect(await eslint.isPathIgnored(path)).toBe(true);
  for (const path of [
    "src/lib/api.ts",
    "src/backend/fns/run-audit.server.ts",
    "supabase-source/functions/run-audit/index.ts",
    "tests/engine_golden.test.ts",
  ])
    expect(await eslint.isPathIgnored(path)).toBe(false);
});

it("browser sources do not invoke the server-only retirement function", () => {
  const paths = ["src/lib", "src/pages", "src/components", "src/routes"];
  const calls: string[] = [];
  const scan = (folder: string) => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const path = resolve(folder, entry.name);
      if (entry.isDirectory()) scan(path);
      else if (/\.[jt]sx?$/.test(path) && !path.includes("/routes/api/")) {
        if (/\brpc\s*\(\s*["']ai_model_retirements["']/.test(readFileSync(path, "utf8")))
          calls.push(path);
      }
    }
  };
  paths.forEach(scan);
  expect(calls).toEqual([]);
});
